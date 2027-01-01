import type { ComponentProps } from "react";
import type { ClerkProvider } from "@clerk/react";
import { say } from "@/lib/say";

/**
 * What the forms of the sign-in service say: signing in and up, the code sent by email, a forgotten password, and what may go wrong.
 * Clerk draws these forms; whatever is not listed here stays English in every language.
 */
export function signInWords(): NonNullable<ComponentProps<typeof ClerkProvider>["localization"]> {
  const code = { title: say("Check your email"), subtitle: say("Enter the code we sent you."), formTitle: say("Code from the email"), resendButton: say("No code yet? Send it again") };
  const other = say("Use another method");
  return {
    formFieldLabel__emailAddress: say("Email address"),
    formFieldLabel__emailAddress_username: say("Email address or username"),
    formFieldLabel__password: say("Password"),
    formFieldLabel__firstName: say("First name"),
    formFieldLabel__lastName: say("Last name"),
    formFieldLabel__newPassword: say("New password"),
    formFieldLabel__confirmPassword: say("The new password once more"),
    formFieldLabel__signOutOfOtherSessions: say("Sign out on all other devices"),
    formFieldInputPlaceholder__emailAddress: say("Enter your email address"),
    formFieldInputPlaceholder__emailAddress_username: say("Enter your email address or username"),
    formFieldInputPlaceholder__password: say("Enter your password"),
    formFieldInputPlaceholder__signUpPassword: say("Choose a password"),
    formFieldInputPlaceholder__firstName: say("First name"),
    formFieldInputPlaceholder__lastName: say("Last name"),
    formFieldHintText__optional: say("Optional"),
    formFieldAction__forgotPassword: say("Forgot password?"),
    formButtonPrimary: say("Continue"),
    formButtonPrimary__verify: say("Continue"),
    footerActionLink__useAnotherMethod: other,
    backButton: say("Back"),
    dividerText: say("or"),
    socialButtonsBlockButton: say("Continue with {name}", { name: "{{provider|titleize}}" }),
    signIn: {
      start: { title: say("Welcome back"), subtitle: say("Sign in to your trading account"), actionText: say("No account yet?"), actionLink: say("Sign up") },
      password: { title: say("Enter your password"), subtitle: say("Sign in to your trading account"), actionLink: other },
      emailCode: code,
      alternativeMethods: { title: other, blockButton__emailCode: say("Send a code to {email}", { email: "{{identifier}}" }), blockButton__password: say("Sign in with your password") },
      forgotPasswordAlternativeMethods: { title: say("Forgot password?"), label__alternativeMethods: say("Or sign in another way"), blockButton__resetPassword: say("Reset your password") },
      forgotPassword: { ...code, title: say("Reset your password"), subtitle_email: code.subtitle },
      resetPassword: { title: say("Choose a new password"), formButtonPrimary: say("Save the new password"), successMessage: say("Your password is changed. One moment, you’re being signed in."), requiredMessage: say("For your safety, please choose a new password.") },
    },
    signUp: {
      start: { title: say("Create your account"), subtitle: say("TraderBoard opens by invitation."), actionText: say("Already have an account?"), actionLink: say("Sign in") },
      emailCode: code,
      continue: { title: say("One last step"), subtitle: say("Please fill in what is still missing."), actionText: say("Already have an account?"), actionLink: say("Sign in") },
    },
    unstable__errors: {
      form_identifier_not_found: say("We don’t know this email address or username yet. Please check it, or sign up."),
      form_identifier_exists__email_address: say("This email address has an account already. Please sign in."),
      form_password_incorrect: say("This password isn’t right. Try again, or reset it."),
      form_password_or_identifier_incorrect: say("The email address or the password isn’t right. Please check both."),
      form_password_length_too_short: say("Please choose a password with at least 8 characters."),
      form_password_pwned: say("This password was found in a data leak of another site. Please choose a different one."),
      form_code_incorrect: say("This code isn’t right. Please take the one from the newest email."),
      form_param_format_invalid__email_address: say("Please enter a complete email address."),
      form_param_nil: say("Please fill this in."),
      captcha_invalid: say("The security check didn’t go through. Please reload the page and try again."),
      session_exists: say("You’re signed in already."),
    },
  };
}
