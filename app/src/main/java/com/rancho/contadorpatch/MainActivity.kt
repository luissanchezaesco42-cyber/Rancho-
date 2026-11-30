package com.rancho.contadorpatch

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var store: CountStore
    private lateinit var adapter: ModelAdapter
    private lateinit var totalView: TextView
    private lateinit var emptyView: TextView
    private lateinit var flashView: TextView
    private lateinit var permissionPanel: View
    private lateinit var previewView: PreviewView

    private val gate = ScanGate()
    private val resolver = LabelResolver()
    private val handler = Handler(Looper.getMainLooper())
    private val hideFlash = Runnable { flashView.visibility = View.INVISIBLE }
    private lateinit var cameraExecutor: ExecutorService
    private val scanner = BarcodeScanning.getClient()
    private val tone: ToneGenerator? = try {
        ToneGenerator(AudioManager.STREAM_MUSIC, 80)
    } catch (_: Exception) {
        null
    }

    private val permissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) startCamera() else permissionPanel.visibility = View.VISIBLE
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        store = CountStore(this)
        cameraExecutor = Executors.newSingleThreadExecutor()

        previewView = findViewById(R.id.preview)
        totalView = findViewById(R.id.total)
        emptyView = findViewById(R.id.empty)
        flashView = findViewById(R.id.flash)
        permissionPanel = findViewById(R.id.permissionPanel)

        adapter = ModelAdapter { key, delta ->
            store.add(key, delta)
            refresh()
        }
        findViewById<RecyclerView>(R.id.list).apply {
            layoutManager = LinearLayoutManager(this@MainActivity)
            adapter = this@MainActivity.adapter
        }

        findViewById<Button>(R.id.btnGrant).setOnClickListener {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
        findViewById<Button>(R.id.btnExport).setOnClickListener { export() }
        findViewById<Button>(R.id.btnReset).setOnClickListener { confirmReset() }

        refresh()

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED
        ) {
            startCamera()
        } else {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    private fun startCamera() {
        permissionPanel.visibility = View.GONE
        val providerFuture = ProcessCameraProvider.getInstance(this)
        providerFuture.addListener({
            val provider = providerFuture.get()

            val preview = Preview.Builder().build()
            preview.setSurfaceProvider(previewView.surfaceProvider)

            val analysis = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()
            analysis.setAnalyzer(cameraExecutor) { proxy ->
                @Suppress("UnsafeOptInUsageError")
                val media = proxy.image
                if (media == null) {
                    proxy.close()
                } else {
                    val image = InputImage.fromMediaImage(media, proxy.imageInfo.rotationDegrees)
                    scanner.process(image)
                        .addOnSuccessListener { codes ->
                            onCodes(codes.mapNotNull { it.rawValue })
                        }
                        .addOnCompleteListener { proxy.close() }
                }
            }

            provider.unbindAll()
            provider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
        }, ContextCompat.getMainExecutor(this))
    }

    /** Se llama en el hilo principal con todos los códigos vistos en un fotograma. */
    private fun onCodes(values: List<String>) {
        val key = resolver.resolve(values)
        if (!gate.onFrame(values.isNotEmpty(), key, SystemClock.elapsedRealtime()) || key == null) return
        store.add(key, 1)
        refresh()
        feedback(key)
    }

    private fun feedback(key: String) {
        tone?.startTone(ToneGenerator.TONE_PROP_BEEP, 120)
        val vibrator = getSystemService(Vibrator::class.java)
        if (vibrator != null) {
            if (Build.VERSION.SDK_INT >= 26) {
                vibrator.vibrate(VibrationEffect.createOneShot(60, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(60)
            }
        }
        flashView.text = "+1  $key"
        flashView.visibility = View.VISIBLE
        handler.removeCallbacks(hideFlash)
        handler.postDelayed(hideFlash, 700)
    }

    private fun refresh() {
        val data = store.snapshot()
        totalView.text = data.values.sum().toString()
        adapter.submit(data.entries.map { it.key to it.value })
        emptyView.visibility = if (data.isEmpty()) View.VISIBLE else View.GONE
    }

    private fun export() {
        val data = store.snapshot()
        if (data.isEmpty()) return
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, getString(R.string.csv_subject))
            putExtra(Intent.EXTRA_TEXT, LabelLogic.toCsv(data))
        }
        startActivity(Intent.createChooser(send, getString(R.string.action_export)))
    }

    private fun confirmReset() {
        if (store.total() == 0) return
        AlertDialog.Builder(this)
            .setTitle(R.string.reset_title)
            .setMessage(R.string.reset_message)
            .setPositiveButton(R.string.yes) { _, _ ->
                store.clear()
                refresh()
            }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    override fun onDestroy() {
        super.onDestroy()
        handler.removeCallbacksAndMessages(null)
        scanner.close()
        tone?.release()
        cameraExecutor.shutdown()
    }

    private class ModelAdapter(
        private val onDelta: (String, Int) -> Unit
    ) : RecyclerView.Adapter<ModelAdapter.VH>() {

        private var items: List<Pair<String, Int>> = emptyList()

        fun submit(list: List<Pair<String, Int>>) {
            items = list
            notifyDataSetChanged()
        }

        class VH(view: View) : RecyclerView.ViewHolder(view) {
            val code: TextView = view.findViewById(R.id.code)
            val count: TextView = view.findViewById(R.id.count)
            val minus: Button = view.findViewById(R.id.minus)
            val plus: Button = view.findViewById(R.id.plus)
        }

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH =
            VH(LayoutInflater.from(parent.context).inflate(R.layout.item_model, parent, false))

        override fun onBindViewHolder(holder: VH, position: Int) {
            val (key, n) = items[position]
            holder.code.text = key
            holder.count.text = n.toString()
            holder.minus.setOnClickListener { onDelta(key, -1) }
            holder.plus.setOnClickListener { onDelta(key, +1) }
        }

        override fun getItemCount(): Int = items.size
    }
}
