plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

/** Same names as the web build. Without them the app simply works on this phone only. */
fun env(name: String): String = "\"" + (System.getenv(name) ?: "").trim().replace("\"", "") + "\""

android {
    namespace = "com.dailytracker.app"
    compileSdk = 35
    defaultConfig {
        // The id the app has always had: a new version must install over the old one and keep its data.
        applicationId = "com.dailytracker.app"
        minSdk = 26
        targetSdk = 35
        // The release workflow passes both; a build on this computer is only for trying out.
        versionCode = System.getenv("VERSION_CODE")?.toIntOrNull() ?: 1
        versionName = System.getenv("VERSION_NAME")?.ifBlank { null } ?: "1.0.0"
        buildConfigField("String", "SUPABASE_URL", env("VITE_SUPABASE_URL"))
        buildConfigField("String", "SUPABASE_ANON_KEY", env("VITE_SUPABASE_ANON_KEY"))
    }
    // Signing comes from the environment only, with the same names as the current app. Without it a
    // release build is simply left unsigned.
    val store = System.getenv("ANDROID_KEYSTORE_PATH")
    val storePass = System.getenv("ANDROID_KEYSTORE_PASSWORD")
    val alias = System.getenv("ANDROID_KEY_ALIAS")
    if (store != null && storePass != null && alias != null) signingConfigs.create("release") {
        storeFile = file(store)
        storePassword = storePass
        keyAlias = alias
        keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: storePass
    }
    buildTypes.getByName("release") {
        isMinifyEnabled = true
        isShrinkResources = true
        proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        signingConfig = signingConfigs.findByName("release")
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("androidx.health.connect:connect-client:1.1.0-alpha10")
    testImplementation("junit:junit:4.13.2")
}
