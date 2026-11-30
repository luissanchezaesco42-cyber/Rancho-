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
    fun gateCountsOncePerBagButAgainAfterGap() {
        val gate = ScanGate(800)
        assertTrue(gate.accept("A", 0))
        assertFalse(gate.accept("A", 300))   // misma bolsa, sigue en vista
        assertFalse(gate.accept("A", 900))   // seguía visible (último visto 300)
        assertTrue(gate.accept("A", 2000))   // desapareció >800 ms -> otra bolsa
        assertTrue(gate.accept("B", 2100))   // otro modelo cuenta de inmediato
    }

    @Test
    fun csvHasRowsAndTotal() {
        val csv = LabelLogic.toCsv(linkedMapOf("A" to 2, "B" to 3))
        assertEquals("modelo,cantidad\n\"A\",2\n\"B\",3\nTOTAL,5\n", csv)
    }
}
