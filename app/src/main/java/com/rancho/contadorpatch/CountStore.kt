package com.rancho.contadorpatch

import android.content.Context
import org.json.JSONObject

/** Guarda los conteos en el teléfono para no perderlos si se cierra la app. */
class CountStore(context: Context) {
    private val prefs = context.getSharedPreferences("counts", Context.MODE_PRIVATE)
    private val counts = LinkedHashMap<String, Int>()

    init {
        val raw = prefs.getString("data", null)
        if (raw != null) {
            try {
                val json = JSONObject(raw)
                for (k in json.keys()) counts[k] = json.getInt(k)
            } catch (_: Exception) {
                counts.clear()
            }
        }
    }

    fun snapshot(): Map<String, Int> = LinkedHashMap(counts)

    fun total(): Int = counts.values.sum()

    /** Suma [delta] al modelo; si llega a 0 o menos, el modelo se elimina. */
    fun add(key: String, delta: Int) {
        val next = (counts[key] ?: 0) + delta
        if (next <= 0) counts.remove(key) else counts[key] = next
        save()
    }

    fun clear() {
        counts.clear()
        save()
    }

    private fun save() {
        val json = JSONObject()
        for ((k, v) in counts) json.put(k, v)
        prefs.edit().putString("data", json.toString()).apply()
    }
}
