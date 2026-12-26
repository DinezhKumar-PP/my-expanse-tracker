package com.example.expensetracker.profile;

import java.util.List;
import java.util.Optional;

import com.example.expensetracker.user.LoggedInUser;

import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Finds the profile that a request is about, and answers 404 to anyone who is not in it. */
@Component
class OpenProfileResolver implements HandlerMethodArgumentResolver, WebMvcConfigurer {

    private static final String PARAMETER = "profile";

    private final ProfileRepository profiles;
    private final MemberRepository members;

    OpenProfileResolver(ProfileRepository profiles, MemberRepository members) {
        this.profiles = profiles;
        this.members = members;
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(this);
    }

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return parameter.getParameterType() == OpenProfile.class;
    }

    @Override
    public OpenProfile resolveArgument(MethodParameter parameter, ModelAndViewContainer container, NativeWebRequest request,
            WebDataBinderFactory binders) {
        LoggedInUser user = (LoggedInUser) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        String wanted = request.getParameter(PARAMETER);
        Optional<Long> found = wanted == null
            ? profiles.findByOwnerIdAndName(user.getId(), Profile.OWN).map(Profile::getId)
            : numberIn(wanted).filter(id -> members.existsByProfileIdAndUserIdAndJoinedAtIsNotNull(id, user.getId()));
        return found.map(id -> new OpenProfile(id, user.getId()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private static Optional<Long> numberIn(String text) {
        try {
            return Optional.of(Long.valueOf(text));
        }
        catch (NumberFormatException e) {
            return Optional.empty();
        }
    }
}
