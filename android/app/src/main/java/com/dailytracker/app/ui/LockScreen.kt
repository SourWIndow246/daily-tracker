package com.dailytracker.app.ui

import androidx.compose.foundation.background
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Whether this phone has a fingerprint or face set up that is strong enough to rely on. */
fun ComponentActivity.hasBiometric(): Boolean = Build.VERSION.SDK_INT >= 30 &&
    getSystemService(BiometricManager::class.java)?.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS

fun ComponentActivity.askBiometric(onOk: () -> Unit) {
    if (!hasBiometric()) return
    BiometricPrompt.Builder(this).setTitle("Unlock Daily").setNegativeButton("Use PIN", mainExecutor) { _, _ -> }.build()
        .authenticate(CancellationSignal(), mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) = onOk()
        })
}

@Composable
fun PinInput(label: String, value: String, error: String?, enabled: Boolean = true, onDone: () -> Unit, onChange: (String) -> Unit) = Field(
    label, value, { onChange(it.filter(Char::isDigit).take(6)) }, enabled = enabled, error = error, look = PasswordVisualTransformation(),
    keys = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done), actions = KeyboardActions(onDone = { onDone() }),
)

@Composable
fun LockScreen(activity: ComponentActivity, app: DailyApp, lock: Row) {
    val scope = rememberCoroutineScope()
    var pin by remember { mutableStateOf("") }
    var checking by remember { mutableStateOf(false) }
    var wrong by remember { mutableStateOf(false) }
    val now by produceState(System.currentTimeMillis()) { while (true) { delay(500); value = System.currentTimeMillis() } }
    val wait = lockWait(lock, now)
    fun open() { app.edit { settings.appLock?.let { setSettings(settings.with("appLock" to it.with("failed" to 0, "lockedUntil" to 0))) } }; app.locked.value = false }
    fun check() {
        if (checking || !validPin(pin) || lockWait(lock, System.currentTimeMillis()) > 0) return
        checking = true
        scope.launch {
            val ok = withContext(Dispatchers.Default) { pinMatches(pin, lock) }
            // Counted and saved before another try is allowed.
            if (ok) open() else { app.edit { settings.appLock?.let { setSettings(settings.with("appLock" to wrongPin(it, now))) } }.join(); wrong = true }
            pin = ""
            checking = false
        }
    }
    val finger = lock.bool("biometric") == true && activity.hasBiometric()
    LaunchedEffect(Unit) { if (finger) activity.askBiometric(::open) }
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(Modifier.fillMaxSize().safeDrawingPadding().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
            Icon(Lines.Lock, null, Modifier.size(30.dp), tint = MaterialTheme.colorScheme.primary)
            Text("Enter your PIN", style = MaterialTheme.typography.headlineMedium)
            val left = 5 - (lock.int("failed") ?: 0) % 5
            val message = if (wait > 0) "Too many tries. Wait ${clock(wait)}." else if (wrong) "That PIN is not right. $left ${if (left == 1) "try" else "tries"} left before a wait." else null
            // Left on during the check: a field that is switched off loses the keyboard, and the next try would need a tap first.
            PinInput("PIN", pin, message, wait == 0L, ::check) { if (!checking) { pin = it; wrong = false } }
            Button(::check, Modifier.fillMaxWidth(), enabled = validPin(pin) && wait == 0L && !checking) { Text(if (checking) "Checking…" else "Unlock") }
            if (finger) TextButton({ activity.askBiometric(::open) }) { Text("Use fingerprint or face") }
            Muted("Forgot it? Clearing the app's storage in your phone's settings removes the PIN and everything stored here.")
        }
    }
}
