package pl.ur.pawoom.lab4;

import java.net.URI;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerResponse;

@SpringBootApplication
@RestController
public class GatewayApplication {
    public static void main(String[] args) {
        SpringApplication.run(GatewayApplication.class, args);
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok", "service", "API-GATEWAY");
    }

    // Aplikacja magazynowa (static/app) pod /app/; panel testowy API pozostaje pod /.
    @Bean
    RouterFunction<ServerResponse> warehouseApp(@Value("classpath:/static/app/index.html") Resource index) {
        return RouterFunctions.route()
            .GET("/app", request -> ServerResponse.permanentRedirect(URI.create("/app/")).build())
            .GET("/app/", request -> ServerResponse.ok().contentType(MediaType.TEXT_HTML).bodyValue(index))
            .build();
    }
}
