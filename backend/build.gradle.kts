import org.springframework.boot.gradle.plugin.SpringBootPlugin

plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.spring)
    alias(libs.plugins.spring.boot)
    alias(libs.plugins.ktlint)
}

group = "io.github.snownumb"
version = "0.0.1-SNAPSHOT"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(25)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    // BOM через platform, а не io.spring.dependency-management: тот навязывает свою версию Kotlin
    // и классам ktlint, из-за чего линтер падает при старте
    implementation(platform(SpringBootPlugin.BOM_COORDINATES))

    implementation(libs.jgit)
    implementation(libs.kotlin.reflect)
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.spring.boot.starter.actuator)
    implementation(libs.spring.boot.starter.data.mongodb)
    implementation(libs.spring.boot.starter.webmvc)

    testImplementation(libs.spring.boot.starter.webmvc.test)
    testImplementation(libs.spring.boot.testcontainers)
    testImplementation(libs.testcontainers.mongodb)
    testImplementation(libs.archunit)
    testRuntimeOnly(libs.junit.platform.launcher)
}

kotlin {
    compilerOptions {
        freeCompilerArgs.add("-Xjsr305=strict")
    }
}

ktlint {
    // Версия закреплена, чтобы обновление плагина не меняло правила молча
    version = libs.versions.ktlint.cli
}

tasks.withType<Test> {
    useJUnitPlatform()
    // Тест сверяет контракт с приложением: правка только контракта тоже должна его перезапускать
    inputs.file("../docs/api/openapi.yaml").withPathSensitivity(PathSensitivity.RELATIVE)
    // Замер идёт минутами, поэтому включается только явно. Куча задана, чтобы цифры не зависели от машины,
    // вывод виден, а прежний результат задачи не подменяет новый прогон
    if (providers.systemProperty("codeopolis.measure").orNull == "true") {
        systemProperty("codeopolis.measure", "true")
        maxHeapSize = "2g"
        testLogging.showStandardStreams = true
        outputs.upToDateWhen { false }
    }
}

// Нужен только исполняемый jar: Dockerfile берёт его по маске
tasks.jar {
    enabled = false
}
