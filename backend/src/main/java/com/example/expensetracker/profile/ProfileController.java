package com.example.expensetracker.profile;

import com.example.expensetracker.profile.ProfileService.MyProfiles;
import com.example.expensetracker.user.LoggedInUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Every call answers with the profiles and invitations as they are afterwards. */
@RestController
@RequestMapping("/api/profiles")
class ProfileController {

    record ProfileRequest(
        @NotBlank(message = "Enter a name")
        @Size(max = 40, message = "Use 40 characters or fewer")
        String name) {
    }

    record InvitationRequest(
        @NotBlank(message = "Enter a username")
        String username) {
    }

    private final ProfileService profiles;

    ProfileController(ProfileService profiles) {
        this.profiles = profiles;
    }

    @GetMapping
    MyProfiles list(@AuthenticationPrincipal LoggedInUser user) {
        return profiles.listFor(user.getId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    MyProfiles create(@Valid @RequestBody ProfileRequest request, @AuthenticationPrincipal LoggedInUser user) {
        profiles.create(user.getId(), request.name());
        return list(user);
    }

    @PutMapping("/{id}")
    MyProfiles rename(@PathVariable Long id, @Valid @RequestBody ProfileRequest request, @AuthenticationPrincipal LoggedInUser user) {
        profiles.rename(user.getId(), id, request.name());
        return list(user);
    }

    @DeleteMapping("/{id}")
    MyProfiles delete(@PathVariable Long id, @AuthenticationPrincipal LoggedInUser user) {
        profiles.delete(user.getId(), id);
        return list(user);
    }

    @PostMapping("/{id}/members")
    MyProfiles invite(@PathVariable Long id, @Valid @RequestBody InvitationRequest request,
            @AuthenticationPrincipal LoggedInUser user) {
        profiles.invite(user.getId(), id, request.username());
        return list(user);
    }

    @DeleteMapping("/{id}/members/{username}")
    MyProfiles remove(@PathVariable Long id, @PathVariable String username, @AuthenticationPrincipal LoggedInUser user) {
        profiles.remove(user.getId(), id, username);
        return list(user);
    }

    @PostMapping("/{id}/join")
    MyProfiles join(@PathVariable Long id, @AuthenticationPrincipal LoggedInUser user) {
        profiles.join(user.getId(), id);
        return list(user);
    }
}
