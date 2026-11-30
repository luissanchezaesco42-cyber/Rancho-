package com.rancho.contadorpatch

/** Lógica pura (sin Android) para que se pueda probar en la JVM. */
object LabelLogic {

    private val AIM_PREFIX = Regex("^\\][A-Za-z][0-9A-Za-z]")

    /** Quita el identificador de simbología AIM que ML Kit deja delante (por ejemplo "]C1"). */
    fun normalize(raw: String): String = raw.trim().replace(AIM_PREFIX, "").trim()

    /** Genera el texto CSV: modelo,cantidad + fila de total. */
    fun toCsv(counts: Map<String, Int>): String {
        val sb = StringBuilder("modelo,cantidad\n")
        for ((k, v) in counts) sb.append('"').append(k.replace("\"", "\"\"")).append("\",").append(v).append('\n')
        sb.append("TOTAL,").append(counts.values.sum()).append('\n')
        return sb.toString()
    }
}

/**
 * Una etiqueta CommScope trae varios códigos de barras: 1P (producto), 3P (UPC) y cantidad.
 * Solo el producto identifica el modelo. El UPC se aprende cuando se ve junto al producto,
 * para poder reconocer la bolsa aunque en un fotograma solo salga el UPC.
 */
class LabelResolver {
    private val upcToProduct = HashMap<String, String>()

    /** Devuelve la clave del modelo o null si el fotograma no permite identificar una bolsa. */
    fun resolve(rawValues: List<String>): String? {
        val codes = rawValues.map { LabelLogic.normalize(it) }.filter { it.isNotEmpty() }

        val product = codes.firstOrNull { it.length > 2 && it.startsWith("1P", ignoreCase = true) }
            ?.substring(2)?.trim()?.takeIf { it.isNotEmpty() }
        val upc = codes.firstOrNull { it.length > 2 && it.startsWith("3P", ignoreCase = true) }
            ?.substring(2)?.trim()?.takeIf { it.isNotEmpty() }

        if (product != null) {
            if (upc != null) upcToProduct[upc] = product
            return product
        }
        if (upc != null) return upcToProduct[upc] // UPC sin producto conocido: se ignora

        // Etiquetas sin prefijos: código más largo (alfanumérico primero). Descarta cantidades cortas.
        val others = codes.filter { it.length >= 6 }
        return others.filter { c -> c.any { it.isLetter() } }.maxByOrNull { it.length }
            ?: others.maxByOrNull { it.length }
    }
}

/**
 * Cuenta UNA vez por presencia de bolsa. Mientras la cámara vea cualquier código de barras se
 * considera la misma bolsa; solo tras [gapMs] sin ver ningún código empieza una presencia nueva.
 * El código de producto debe leerse igual en [confirmations] fotogramas seguidos (descarta lecturas borrosas).
 */
class ScanGate(private val gapMs: Long = 1000, private val confirmations: Int = 2) {
    private var lastAnySeen = Long.MIN_VALUE / 2
    private var counted = false
    private var candidate: String? = null
    private var hits = 0

    /** Devuelve true si este fotograma debe sumar 1. */
    fun onFrame(anyCode: Boolean, key: String?, nowMs: Long): Boolean {
        if (!anyCode) return false
        if (nowMs - lastAnySeen > gapMs) {
            counted = false
            candidate = null
            hits = 0
        }
        lastAnySeen = nowMs
        if (counted || key == null) return false
        if (key == candidate) hits++ else {
            candidate = key
            hits = 1
        }
        if (hits >= confirmations) {
            counted = true
            return true
        }
        return false
    }
}
