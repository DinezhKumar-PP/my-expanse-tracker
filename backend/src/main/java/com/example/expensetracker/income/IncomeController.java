package com.example.expensetracker.income;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import com.example.expensetracker.Years;
import com.example.expensetracker.income.IncomeRepository.Line;
import com.example.expensetracker.profile.OpenProfile;
import com.example.expensetracker.profile.ProfileService;
import com.example.expensetracker.user.UserAccount;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/income")
class IncomeController {

    /** @param by the username of who received it. Without one that is whoever adds it, and stays the same in a change. */
    record IncomeRequest(
        @NotBlank(message = "Enter a description")
        @Size(max = 140, message = "Use 140 characters or fewer")
        String description,

        @NotNull(message = "Enter an amount")
        @DecimalMin(value = "0.01", message = "Enter an amount above zero")
        @Digits(integer = 10, fraction = 2, message = "Use at most 10 digits and 2 decimal places")
        BigDecimal amount,

        @NotNull(message = "Choose a date")
        LocalDate receivedOn,

        String by) {
    }

    private final IncomeRepository income;
    private final ProfileService profiles;

    IncomeController(IncomeRepository income, ProfileService profiles) {
        this.income = income;
        this.profiles = profiles;
    }

    /** Oldest first, the order of a ledger. */
    @GetMapping
    List<Line> list(@RequestParam @Min(Years.FIRST) @Max(Years.LAST) int year, OpenProfile profile) {
        return income.lines(profile.id(), LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Line create(@Valid @RequestBody IncomeRequest request, OpenProfile profile) {
        Years.check("receivedOn", request.receivedOn());
        UserAccount person = profiles.personFor(profile, request.by(), profile.userId());
        Income entry = new Income(profile.id(), person.getId(), request.description(), request.amount(), request.receivedOn());
        return save(entry, person, profile);
    }

    @PutMapping("/{id}")
    Line update(@PathVariable Long id, @Valid @RequestBody IncomeRequest request, OpenProfile profile) {
        Years.check("receivedOn", request.receivedOn());
        Income entry = find(id, profile);
        UserAccount person = profiles.personFor(profile, request.by(), entry.getUserId());
        entry.update(person.getId(), request.description(), request.amount(), request.receivedOn());
        return save(entry, person, profile);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id, OpenProfile profile) {
        income.delete(find(id, profile));
        profiles.changed(profile);
    }

    private Income find(Long id, OpenProfile profile) {
        return income.findByIdAndProfileId(id, profile.id())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private Line save(Income entry, UserAccount person, OpenProfile profile) {
        income.save(entry);
        profiles.changed(profile);
        return new Line(entry.getId(), entry.getDescription(), entry.getAmount(), entry.getReceivedOn(), person.getUsername());
    }
}
