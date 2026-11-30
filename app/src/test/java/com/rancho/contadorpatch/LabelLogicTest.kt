package com.rancho.contadorpatch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LabelLogicTest {

    // Valores reales leídos por ML Kit en una etiqueta CommScope
    private val product = "]C11PNPC06UVDB-BL010F"
    private val upc = "]C13P191516140202"
    private val qty = "]C11EA"

    @Test
    fun usesOnlyProductCodeFromFullLabel() {
        assertEquals("NPC06UVDB-BL010F", LabelResolver().resolve(listOf(upc, qty, product)))
    }

    @Test
    fun ignoresUpcAndQuantityAlone() {
        val r = LabelResolver()
        assertNull(r.resolve(listOf(upc)))
        assertNull(r.resolve(listOf(qty)))
        assertNull(r.resolve(listOf(upc, qty)))
    }

    @Test
    fun learnsUpcAndResolvesItLater() {
        val r = LabelResolver()
        assertEquals("NPC06UVDB-BL010F", r.resolve(listOf(upc, product)))
        assertEquals("NPC06UVDB-BL010F", r.resolve(listOf(upc)))
    }

    @Test
    fun unprefixedLabelsFallBackToLongestCode() {
        val r = LabelResolver()
        assertEquals("10024821", r.resolve(listOf("10024821")))
        assertEquals("NPC6ASZDB-BL001M", r.resolve(listOf("191516031272", "NPC6ASZDB-BL001M", "1")))
        assertNull(r.resolve(emptyList()))
    }

    @Test
    fun normalizeStripsAimPrefix() {
        assertEquals("1PABC", LabelLogic.normalize("]C11PABC"))
        assertEquals("ABC", LabelLogic.normalize("  ABC "))
    }

    @Test
    fun oneBagHeldStillCountsOnceEvenWithFlicker() {
        val g = ScanGate(1000, 2)
        assertFalse(g.onFrame(true, "A", 0))        // 1.ª lectura: falta confirmar
        assertTrue(g.onFrame(true, "A", 100))       // confirmada -> suma
        assertFalse(g.onFrame(true, null, 300))     // solo UPC/cantidad visibles
        assertFalse(g.onFrame(true, "A", 900))      // vuelve el producto: misma bolsa
        assertFalse(g.onFrame(false, null, 1500))   // sin códigos
        assertFalse(g.onFrame(true, "A", 1800))     // 900 ms desde el último código visto: sigue siendo la misma bolsa
    }

    @Test
    fun newBagAfterGapCountsAgain() {
        val g = ScanGate(1000, 2)
        assertFalse(g.onFrame(true, "A", 0))
        assertTrue(g.onFrame(true, "A", 100))
        assertFalse(g.onFrame(true, "A", 3000))     // presencia nueva, 1.ª lectura
        assertTrue(g.onFrame(true, "A", 3100))      // confirmada -> suma
    }

    @Test
    fun misreadKeyNeedsTwoMatchingFrames() {
        val g = ScanGate(1000, 2)
        assertFalse(g.onFrame(true, "A1", 0))       // lectura borrosa
        assertFalse(g.onFrame(true, "A", 100))
        assertTrue(g.onFrame(true, "A", 200))
        assertFalse(g.onFrame(true, "A1", 300))     // ya contada: ignora
    }

    @Test
    fun csvHasRowsAndTotal() {
        val csv = LabelLogic.toCsv(linkedMapOf("A" to 2, "B" to 3))
        assertEquals("modelo,cantidad\n\"A\",2\n\"B\",3\nTOTAL,5\n", csv)
    }
}
