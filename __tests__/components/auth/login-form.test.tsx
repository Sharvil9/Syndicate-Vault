import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { describe, it, expect, jest, beforeEach } from "@jest/globals"
import LoginForm from "@/components/auth/login-form"

// Mock Next.js router
const mockPush = jest.fn()
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => new URLSearchParams(),
}))

// Mock auth actions
const mockSignIn = jest.fn()
jest.mock("@/lib/actions/auth", () => ({
  signIn: mockSignIn,
}))

// Mock useActionState
jest.mock("react", () => ({
  ...jest.requireActual("react"),
  useActionState: (action: any, initialState: any) => [null, action],
}))

describe("LoginForm", () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it("should render login form fields", () => {
    render(<LoginForm />)
    
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument()
  })

  it("should show validation errors for empty fields", async () => {
    render(<LoginForm />)
    
    const form = screen.getByRole("button", { name: /sign in/i }).closest("form")!
    fireEvent.submit(form)

    // HTML5 validation should prevent submission
    const emailInput = screen.getByLabelText(/email/i) as HTMLInputElement
    const passwordInput = screen.getByLabelText(/password/i) as HTMLInputElement
    
    expect(emailInput.validity.valid).toBe(false)
    expect(passwordInput.validity.valid).toBe(false)
  })

  it("should validate email format", () => {
    render(<LoginForm />)
    
    const emailInput = screen.getByLabelText(/email/i) as HTMLInputElement
    fireEvent.change(emailInput, { target: { value: "invalid-email" } })
    
    expect(emailInput.validity.valid).toBe(false)
    expect(emailInput.validity.typeMismatch).toBe(true)
  })

  it("should handle successful login", async () => {
    mockSignIn.mockResolvedValue({ success: true })
    
    render(<LoginForm />)
    
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "test@example.com" },
    })
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "password123" },
    })
    
    const form = screen.getByRole("button", { name: /sign in/i }).closest("form")!
    fireEvent.submit(form)
    
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/vault")
    })
  })

  it("should display error messages", async () => {
    const errorMessage = "Invalid email or password"
    
    // Mock the useActionState hook to return an error state
    const mockUseActionState = jest.fn().mockReturnValue([
      { error: errorMessage },
      mockSignIn
    ])
    
    jest.doMock("react", () => ({
      ...jest.requireActual("react"),
      useActionState: mockUseActionState,
    }))

    render(<LoginForm />)
    
    expect(screen.getByText(errorMessage)).toBeInTheDocument()
    expect(screen.getByRole("alert")).toBeInTheDocument()
  })

  it("should show loading state during submission", async () => {
    // Mock form status
    jest.mock("react-dom", () => ({
      ...jest.requireActual("react-dom"),
      useFormStatus: () => ({ pending: true }),
    }))

    render(<LoginForm />)
    
    expect(screen.getByText(/signing in/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /signing in/i })).toBeDisabled()
  })

  it("should have proper accessibility attributes", () => {
    render(<LoginForm />)
    
    const emailInput = screen.getByLabelText(/email/i)
    const passwordInput = screen.getByLabelText(/password/i)
    
    expect(emailInput).toHaveAttribute("type", "email")
    expect(emailInput).toHaveAttribute("required")
    expect(emailInput).toHaveAttribute("aria-describedby", "email-error")
    
    expect(passwordInput).toHaveAttribute("type", "password")
    expect(passwordInput).toHaveAttribute("required")
    expect(passwordInput).toHaveAttribute("aria-describedby", "password-error")
  })

  it("should navigate to signup page", () => {
    render(<LoginForm />)
    
    const signupLink = screen.getByText(/create account/i).closest("a")
    expect(signupLink).toHaveAttribute("href", "/auth/signup")
  })

  it("should navigate to invite signup page", () => {
    render(<LoginForm />)
    
    const inviteLink = screen.getByText(/use invite signup/i).closest("a")
    expect(inviteLink).toHaveAttribute("href", "/invite")
  })

  it("should navigate to magic link page", () => {
    render(<LoginForm />)
    
    const magicLinkLink = screen.getByText(/magic link/i).closest("a")
    expect(magicLinkLink).toHaveAttribute("href", "/auth/magic-link")
  })
})