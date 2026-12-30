package io.github.snownumb.codeopolis

import com.tngtech.archunit.core.importer.ClassFileImporter
import com.tngtech.archunit.core.importer.ImportOption
import com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses
import com.tngtech.archunit.library.Architectures.layeredArchitecture
import org.junit.jupiter.api.Test

class ArchitectureTest {
    private val classes =
        ClassFileImporter()
            .withImportOption(ImportOption.DoNotIncludeTests())
            .importPackages(ROOT)

    // layeredArchitecture падает на пустом слое, поэтому переименование пакета не сделает правило зелёным впустую
    @Test
    fun `domain does not depend on api or analysis`() {
        layeredArchitecture()
            .consideringOnlyDependenciesInLayers()
            .layer("api")
            .definedBy("$ROOT.api..")
            .layer("analysis")
            .definedBy("$ROOT.analysis..")
            .layer("domain")
            .definedBy("$ROOT.domain..")
            .whereLayer("domain")
            .mayNotAccessAnyLayer()
            .check(classes)
    }

    @Test
    fun `storage sees only domain and nobody sees storage`() {
        layeredArchitecture()
            .consideringOnlyDependenciesInLayers()
            .layer("api")
            .definedBy("$ROOT.api..")
            .layer("analysis")
            .definedBy("$ROOT.analysis..")
            .layer("domain")
            .definedBy("$ROOT.domain..")
            .layer("storage")
            .definedBy("$ROOT.storage..")
            .whereLayer("storage")
            .mayOnlyAccessLayers("domain")
            .whereLayer("storage")
            .mayNotBeAccessedByAnyLayer()
            .check(classes)
    }

    @Test
    fun `domain does not know about Spring Data`() {
        noClasses()
            .that()
            .resideInAPackage("$ROOT.domain..")
            .should()
            .dependOnClassesThat()
            .resideInAPackage("org.springframework.data..")
            .allowEmptyShould(false)
            .check(classes)
    }

    @Test
    fun `domain does not know about JGit`() {
        noClasses()
            .that()
            .resideInAPackage("$ROOT.domain..")
            .should()
            .dependOnClassesThat()
            .resideInAPackage("org.eclipse.jgit..")
            .allowEmptyShould(false)
            .check(classes)
    }

    private companion object {
        const val ROOT = "io.github.snownumb.codeopolis"
    }
}
