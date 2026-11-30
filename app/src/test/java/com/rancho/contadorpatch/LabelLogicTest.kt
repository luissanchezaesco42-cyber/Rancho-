package com.rancho.contadorpatch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LabelLogicTest {

    @Test
    fun usesProductCodeWithPrefix1P() {
        val label = listOf("191516031272", "1PNPC6ASZDB-BL001M", "Q1")
        assertEquals("NPC6ASZDB-BL001M", LabelLogic.pickProductCode(label))
    }

    @Test
    fun usesAlphanumericWhenNoPrefix() {
        val label = listOf("191516031272", "NPC6ASZDB-BL001M", "1")
        assertEquals("NPC6ASZDB-BL001M", LabelLogic.pickProductCode(label))
    }

    @Test
    fun fallsBackToLongNumericAndIgnoresQuantity() {
        assertEquals("191516031272", LabelLogic.pickProductCode(listOf("1", "191516031272")))
    }

    @Test
    fun ignoresQuantityOnlyAndEmpty() {
        assertNull(LabelLogic.pickProductCode(listOf("1")))
        assertNull(LabelLogic.pickProductCode(emptyList()))
        assertNull(LabelLogic.pickProductCode(listOf("  ")))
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
