package com.rancho.contadorpatch

/** Lógica pura (sin Android) para que se pueda probar en la JVM. */
object LabelLogic {

    /**
     * Una etiqueta CommScope trae varios códigos de barras (1P producto, 3P UPC, Q cantidad).
     * Devuelve la clave del modelo o null si no hay un código utilizable.
     * Prioridad: código con prefijo "1P" -> alfanumérico -> numérico largo (UPC).
     */
    fun pickProductCode(values: List<String>): String? {
        val clean = values.map { it.trim() }.filter { it.isNotEmpty() }
        if (clean.isEmpty()) return null

        clean.firstOrNull { it.length > 2 && it.startsWith("1P", ignoreCase = true) }
            ?.let { return it.substring(2).trim() }

        clean.filter { c -> c.any { it.isLetter() } }
            .maxByOrNull { it.length }
            ?.let { return it }

        return clean.filter { it.length >= 6 }.maxByOrNull { it.length }
    }

    /** Genera el texto CSV: modelo,cantidad + fila de total. */
    fun toCsv(counts: Map<String, Int>): String {
        val sb = StringBuilder("modelo,cantidad\n")
        for ((k, v) in counts) sb.append('"').append(k.replace("\"", "\"\"")).append("\",").append(v).append('\n')
        sb.append("TOTAL,").append(counts.values.sum()).append('\n')
        return sb.toString()
    }
}

/**
 * Evita contar dos veces la misma bolsa mientras sigue frente a la cámara.
 * Un mismo código vuelve a contar solo si desapareció de la vista más de [gapMs].
 */
class ScanGate(private val gapMs: Long = 800) {
    private var lastKey: String? = null
    private var lastSeen = 0L

    fun accept(key: String, nowMs: Long): Boolean {
        val ok = key != lastKey || nowMs - lastSeen > gapMs
        lastKey = key
        lastSeen = nowMs
        return ok
    }
}
