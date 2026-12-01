package br.com.blocolab.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;

@Service
public class MagicLinkMailer {
    private final JavaMailSender sender;
    private final String publicUrl;
    private final String from;

    public MagicLinkMailer(JavaMailSender sender, @Value("${blocolab.auth.public-url}") String publicUrl,
                           @Value("${blocolab.auth.mail-from}") String from) {
        URI base = URI.create(publicUrl);
        if (!("https".equals(base.getScheme()) || "http".equals(base.getScheme())) || base.getHost() == null
                || base.getRawQuery() != null || base.getRawFragment() != null || base.getUserInfo() != null) {
            throw new IllegalArgumentException("PUBLIC_URL must be an HTTP(S) URL for BlockLab.");
        }
        this.sender = sender;
        this.publicUrl = publicUrl.endsWith("/") ? publicUrl : publicUrl + "/";
        this.from = from;
    }

    public void send(String email, String token, boolean portuguese) {
        String link = publicUrl + "#magic-link=" + token;
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom("BlockLab <" + from + ">");
        message.setTo(email);
        message.setSubject(portuguese ? "Entre no BlockLab" : "Sign in to BlockLab");
        message.setText(portuguese
                ? "Abra este link para entrar no BlockLab. Ele expira em 15 minutos e funciona uma única vez.\n\n"
                    + link + "\n\nSe você não solicitou este link, ignore este e-mail."
                : "Open this link to sign in to BlockLab. It expires in 15 minutes and works once.\n\n"
                    + link + "\n\nIf you didn’t request this link, you can ignore this email.");
        try {
            sender.send(message);
        } catch (MailException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }
    }
}
