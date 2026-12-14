package com.example.demo.controller;

import com.example.demo.entity.User;
import com.example.demo.repository.UserRepository;
import com.example.demo.security.JwtUtil;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthenticationManager authManager;
    private final JwtUtil jwtUtil;
    private final UserRepository userRepo;
    private final PasswordEncoder encoder;

    public AuthController(
            AuthenticationManager authManager,
            JwtUtil jwtUtil,
            UserRepository userRepo,
            PasswordEncoder encoder) {
        this.authManager = authManager;
        this.jwtUtil = jwtUtil;
        this.userRepo = userRepo;
        this.encoder = encoder;
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> req) {
        authManager.authenticate(
            new UsernamePasswordAuthenticationToken(req.get("username"), req.get("password"))
        );
        String token = jwtUtil.generateToken(req.get("username"));
        return ResponseEntity.ok(Map.of("token", token, "username", req.get("username")));
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody Map<String, String> req) {
        String username = req.get("username") != null ? req.get("username").trim() : "";
        String password = req.get("password");
        String actionPwd = req.get("actionPassword") != null ? req.get("actionPassword").trim() : "";

        if (username.isEmpty() || password == null || password.length() < 4) {
            return ResponseEntity.badRequest().body(Map.of("message", "Username and login password (min 4 chars) are required."));
        }
        if (actionPwd.length() < 4) {
            return ResponseEntity.badRequest().body(Map.of("message", "Edit/Delete Action Password (min 4 chars) is required."));
        }
        if (userRepo.findByUsername(username).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Username already exists. Choose another."));
        }

        User user = new User();
        user.setUsername(username);
        user.setPasswordHash(encoder.encode(password));
        user.setActionPasswordHash(encoder.encode(actionPwd));
        User savedUser = userRepo.save(user);

        String token = jwtUtil.generateToken(savedUser.getUsername());
        return ResponseEntity.ok(Map.of(
            "token", token,
            "username", savedUser.getUsername()
        ));
    }

    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(Authentication auth, @RequestBody Map<String, String> req) {
        User user = userRepo.findByUsername(auth.getName()).orElseThrow();
        if (!encoder.matches(req.get("currentPassword"), user.getPasswordHash())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Current password is incorrect"));
        }
        user.setPasswordHash(encoder.encode(req.get("newPassword")));
        userRepo.save(user);
        return ResponseEntity.ok(Map.of("message", "Password updated successfully"));
    }

    @PostMapping("/change-action-password")
    public ResponseEntity<?> changeActionPassword(@RequestBody Map<String, String> req, Principal principal) {
        User user = userRepo.findByUsername(principal.getName())
            .orElseThrow(() -> new RuntimeException("User not found"));

        String currentActionPwd = req.get("currentActionPassword");
        String newActionPwd = req.get("newActionPassword");

        if (currentActionPwd == null || !encoder.matches(currentActionPwd, user.getActionPasswordHash())) {
            return ResponseEntity.status(403).body(Map.of("message", "Current Action Password is incorrect."));
        }
        if (newActionPwd == null || newActionPwd.length() < 4) {
            return ResponseEntity.badRequest().body(Map.of("message", "New Action Password must be at least 4 characters."));
        }

        user.setActionPasswordHash(encoder.encode(newActionPwd));
        userRepo.save(user);
        return ResponseEntity.ok(Map.of("message", "Action Password updated successfully."));
    }
}
