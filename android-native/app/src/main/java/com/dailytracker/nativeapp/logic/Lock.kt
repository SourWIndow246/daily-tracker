package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

// Mirrors src/core/appLock*.ts, with the same record shape. Only a salted hash of the PIN is kept.

private const val ITERATIONS = 210_000
private const val TRIES = 5
private const val FIRST_WAIT = 30_000L
private const val LONGEST_WAIT = 15 * 60_000L

fun validPin(pin: String): Boolean = pin.matches(Regex("[0-9]{4,6}"))

private fun derive(pin: String, salt: ByteArray, iterations: Int): ByteArray =
    SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(PBEKeySpec(pin.toCharArray(), salt, iterations, 256)).encoded

/** Slow on purpose: call it off the main thread. */
fun newLock(pin: String): Row {
    require(validPin(pin)) { "A PIN is 4 to 6 digits." }
    val salt = ByteArray(16).also(SecureRandom()::nextBytes)
    val b64 = Base64.getEncoder()
    return rowOf(
        "salt" to b64.encodeToString(salt), "hash" to b64.encodeToString(derive(pin, salt, ITERATIONS)), "iterations" to ITERATIONS,
        "length" to pin.length, "lockAfterMinutes" to 0, "biometric" to false, "failed" to 0, "lockedUntil" to 0,
    )
}

/** A damaged record is simply "no". */
fun pinMatches(pin: String, lock: Row): Boolean = runCatching {
    val b64 = Base64.getDecoder()
    MessageDigest.isEqual(derive(pin, b64.decode(lock.str("salt")), lock.int("iterations")!!), b64.decode(lock.str("hash")))
}.getOrDefault(false)

/** Counts a wrong try. Every fifth one starts a wait: 30 seconds, doubling, up to 15 minutes. */
fun wrongPin(lock: Row, now: Long): Row {
    val failed = (lock.int("failed") ?: 0) + 1
    if (failed % TRIES != 0) return lock.with("failed" to failed)
    val wait = minOf(LONGEST_WAIT, FIRST_WAIT shl minOf(failed / TRIES - 1, 10))
    return lock.with("failed" to failed, "lockedUntil" to now + wait)
}

/** Milliseconds until the next try. Capped, so winding the clock back cannot stretch it. */
fun lockWait(lock: Row, now: Long): Long = ((lock.long("lockedUntil") ?: 0) - now).coerceIn(0, LONGEST_WAIT)

/** Whether coming back needs the PIN. A clock that moved backwards counts as long enough. */
fun lockDue(afterMinutes: Int, leftAt: Long, now: Long): Boolean = afterMinutes == 0 || now < leftAt || now - leftAt >= afterMinutes * 60_000L
