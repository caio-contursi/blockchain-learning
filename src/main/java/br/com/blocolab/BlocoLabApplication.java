package br.com.blocolab;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class BlocoLabApplication {

    public static void main(String[] args) {
        SpringApplication.run(BlocoLabApplication.class, args);
    }
}
