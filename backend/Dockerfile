FROM eclipse-temurin:25-jdk AS build
WORKDIR /workspace
# Файлы сборки копируются отдельно, чтобы правка кода не перекачивала Gradle и зависимости
COPY gradlew settings.gradle.kts build.gradle.kts ./
COPY gradle gradle
RUN ./gradlew --no-daemon dependencies --configuration runtimeClasspath
COPY src src
# Тесты и линт здесь не запускаются: им нужны Docker и корневой .editorconfig
RUN ./gradlew --no-daemon bootJar \
    && cp build/libs/*.jar application.jar \
    && java -Djarmode=tools -jar application.jar extract --layers --destination extracted

FROM eclipse-temurin:25-jre
WORKDIR /application
RUN groupadd --system app && useradd --system --gid app --no-create-home app
COPY --from=build /workspace/extracted/dependencies/ ./
COPY --from=build /workspace/extracted/spring-boot-loader/ ./
COPY --from=build /workspace/extracted/snapshot-dependencies/ ./
COPY --from=build /workspace/extracted/application/ ./
# Файлы остаются за root, чтобы процесс не мог переписать собственный код
USER app
EXPOSE 8090
ENTRYPOINT ["java", "-jar", "application.jar"]
