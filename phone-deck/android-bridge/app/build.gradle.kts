plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "dev.playground.phonedeck"
    compileSdk = 35

    defaultConfig {
        applicationId = "dev.playground.phonedeck"
        minSdk = 26          // Android 8.0 — needed for answering calls
        targetSdk = 35
        versionCode = 2
        versionName = "1.1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

// Intentionally no third-party dependencies: the WebSocket server, JSON (org.json) and UI
// all use the Android framework, which keeps the APK tiny and easy to audit.
