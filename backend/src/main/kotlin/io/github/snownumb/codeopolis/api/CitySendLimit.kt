package io.github.snownumb.codeopolis.api

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.boot.web.servlet.FilterRegistrationBean
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.web.filter.OncePerRequestFilter
import java.util.concurrent.Semaphore

@ConfigurationProperties("codeopolis.cities")
data class CitiesProperties(
    val sending: Int,
)

// Город целиком лежит в памяти, пока не отдан: без предела параллельные запросы исчерпали бы кучу.
// Лишние ждут, а не получают отказ: ответа для этого в контракте нет. Фильтр, потому что тело
// пишется уже после выхода из контроллера. Медленных клиентов от мест отделяет буфер nginx
private class CitySendLimit(
    sending: Int,
) : OncePerRequestFilter() {
    private val places = Semaphore(sending, true)

    override fun doFilterInternal(
        request: HttpServletRequest,
        response: HttpServletResponse,
        filterChain: FilterChain,
    ) {
        places.acquire()
        try {
            filterChain.doFilter(request, response)
        } finally {
            places.release()
        }
    }
}

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(CitiesProperties::class)
class CitiesConfiguration {
    @Bean
    fun citySendLimit(properties: CitiesProperties) =
        FilterRegistrationBean<OncePerRequestFilter>(CitySendLimit(properties.sending)).apply {
            addUrlPatterns("/api/cities/*")
        }
}
