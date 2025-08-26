# Contributing to Syndicate Vault

## Welcome

Thank you for your interest in contributing to Syndicate Vault! This document provides guidelines and information for contributors.

## Code of Conduct

### Our Standards
- **Respectful Communication**: Treat all contributors with respect
- **Constructive Feedback**: Provide helpful, actionable feedback
- **Collaborative Spirit**: Work together towards common goals
- **Security First**: Prioritize security in all contributions

### Unacceptable Behavior
- Harassment or discrimination of any kind
- Sharing sensitive security information publicly
- Submitting malicious code or vulnerabilities
- Violating intellectual property rights

## Getting Started

### Prerequisites
- Node.js 18+ and npm
- Git version control
- Supabase account for database access
- Basic understanding of TypeScript, Next.js, and React

### Development Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/your-org/syndicate-vault.git
   cd syndicate-vault
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env.local
   # Edit .env.local with your Supabase credentials
   ```

4. **Run database migrations**
   ```bash
   npm run db:migrate
   ```

5. **Start development server**
   ```bash
   npm run dev
   ```

6. **Run tests**
   ```bash
   npm test
   ```

## Development Guidelines

### Code Style

#### TypeScript Standards
- Use strict TypeScript configuration
- Prefer interfaces over types for object shapes
- Use proper generic constraints
- Avoid `any` type - use `unknown` instead

```typescript
// Good
interface User {
  id: string
  email: string
  role: UserRole
}

// Avoid
const user: any = getUserData()
```

#### React/Next.js Patterns
- Use functional components with hooks
- Implement proper error boundaries
- Use Server Components where appropriate
- Follow Next.js App Router conventions

```typescript
// Good - Server Component
export default async function UserPage({ params }: { params: { id: string } }) {
  const user = await getUserById(params.id)
  return <UserProfile user={user} />
}

// Good - Client Component
"use client"
export default function InteractiveForm() {
  const [state, setState] = useState()
  // ... component logic
}
```

#### Database Patterns
- Always use RLS policies
- Implement soft delete for user data
- Use transactions for multi-table operations
- Include proper indexes for performance

```sql
-- Good - Comprehensive RLS policy
CREATE POLICY "Users can view their items" ON items
  FOR SELECT USING (
    deleted_at IS NULL AND
    created_by = auth.uid() AND
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND status = 'approved')
  );
```

### Security Requirements

#### Input Validation
- Validate all inputs using Zod schemas
- Sanitize HTML content with DOMPurify
- Validate file uploads thoroughly
- Check URL safety before storage

```typescript
// Required pattern for API endpoints
export async function POST(request: NextRequest) {
  const body = await request.json()
  const validatedData = createItemSchema.parse(body) // Always validate
  const sanitizedData = InputSanitizer.sanitizeApiInput(validatedData)
  // ... rest of handler
}
```

#### Authentication & Authorization
- Use `withAuth` middleware for protected endpoints
- Use `withAdminAuth` for admin-only endpoints
- Check user status (approved/pending/suspended)
- Log all security-relevant actions

```typescript
// Required pattern for protected endpoints
export const POST = withAuth(async (request: NextRequest, user: AuthenticatedUser) => {
  // Handler implementation with authenticated user
})

export const DELETE = withAdminAuth(async (request: NextRequest, user: AuthenticatedUser) => {
  // Admin-only handler implementation
})
```

#### Error Handling
- Never expose sensitive information in errors
- Use structured error responses
- Log errors with proper context
- Implement proper HTTP status codes

```typescript
// Good error handling
try {
  const result = await riskyOperation()
  return ApiResponseHandler.success(result)
} catch (error) {
  logger.error("Operation failed", { 
    operation: "riskyOperation",
    userId: user.id,
    error: error.message 
  })
  return ApiResponseHandler.error("Operation failed")
}
```

### Testing Requirements

#### Unit Tests
- Test all utility functions
- Test component rendering and interactions
- Test validation schemas
- Achieve 80%+ code coverage

```typescript
// Example test structure
describe("UserService", () => {
  describe("createUser", () => {
    it("should create user with valid data", async () => {
      const userData = { email: "test@example.com", full_name: "Test User" }
      const result = await userService.createUser(userData)
      expect(result.id).toBeTruthy()
    })

    it("should reject invalid email", async () => {
      const userData = { email: "invalid", full_name: "Test User" }
      await expect(userService.createUser(userData)).rejects.toThrow()
    })
  })
})
```

#### Integration Tests
- Test complete user workflows
- Test API endpoint interactions
- Test database constraints and triggers
- Test RLS policy enforcement

#### Security Tests
- Test authentication bypass attempts
- Test authorization boundary violations
- Test input validation edge cases
- Test rate limiting effectiveness

### Performance Guidelines

#### Database Optimization
- Use appropriate indexes
- Implement query optimization
- Use materialized views for complex queries
- Monitor query performance

#### Caching Strategy
- Cache user profiles and permissions
- Cache search results temporarily
- Implement cache invalidation
- Use Redis for distributed caching

#### Frontend Performance
- Implement proper loading states
- Use React.memo for expensive components
- Optimize bundle size
- Implement proper error boundaries

## Contribution Process

### Issue Reporting

#### Bug Reports
Include the following information:
- **Environment**: Browser, OS, Node.js version
- **Steps to Reproduce**: Clear, numbered steps
- **Expected Behavior**: What should happen
- **Actual Behavior**: What actually happens
- **Screenshots**: If applicable
- **Error Messages**: Full error text

#### Feature Requests
Include the following information:
- **Use Case**: Why is this feature needed?
- **Proposed Solution**: How should it work?
- **Alternatives**: Other solutions considered
- **Impact**: Who would benefit from this feature?

### Pull Request Process

#### Before Submitting
1. **Create Issue**: Discuss changes in an issue first
2. **Fork Repository**: Create your own fork
3. **Create Branch**: Use descriptive branch names
4. **Write Tests**: Include comprehensive tests
5. **Update Documentation**: Update relevant docs

#### Branch Naming
- `feature/description` - New features
- `fix/description` - Bug fixes
- `security/description` - Security improvements
- `docs/description` - Documentation updates

#### Commit Messages
Follow conventional commit format:
```
type(scope): description

feat(auth): add magic link authentication
fix(api): resolve rate limiting bypass
security(rls): enhance item access policies
docs(readme): update installation instructions
```

#### Pull Request Template
```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Security improvement
- [ ] Documentation update
- [ ] Performance improvement

## Testing
- [ ] Unit tests added/updated
- [ ] Integration tests added/updated
- [ ] Manual testing completed
- [ ] Security testing performed

## Security Checklist
- [ ] Input validation implemented
- [ ] Authorization checks added
- [ ] No sensitive data exposed
- [ ] Rate limiting considered
- [ ] Audit logging included

## Documentation
- [ ] Code comments added
- [ ] API documentation updated
- [ ] README updated if needed
- [ ] Security docs updated if needed
```

### Code Review Process

#### Review Criteria
- **Functionality**: Does the code work as intended?
- **Security**: Are there any security vulnerabilities?
- **Performance**: Is the code efficient?
- **Maintainability**: Is the code readable and well-structured?
- **Testing**: Are there adequate tests?
- **Documentation**: Is the code properly documented?

#### Review Timeline
- **Initial Review**: Within 48 hours
- **Follow-up**: Within 24 hours of updates
- **Final Approval**: Within 24 hours of final review

#### Approval Requirements
- At least 2 approvals for feature changes
- At least 1 security team approval for security changes
- All CI checks must pass
- No unresolved review comments

## Development Workflow

### Git Workflow
1. **Create Feature Branch**: From latest main
2. **Make Changes**: Implement feature/fix
3. **Write Tests**: Ensure good coverage
4. **Run Checks**: Lint, test, type-check
5. **Commit Changes**: Use conventional commits
6. **Push Branch**: To your fork
7. **Create PR**: With proper description
8. **Address Feedback**: Respond to review comments
9. **Merge**: After approval and CI success

### Quality Gates

#### Pre-commit Hooks
- ESLint checking
- Prettier formatting
- TypeScript compilation
- Basic test execution

#### CI/CD Pipeline
- Full test suite execution
- Security vulnerability scanning
- Code coverage reporting
- Build verification
- Deployment testing

### Release Process

#### Version Management
- Semantic versioning (MAJOR.MINOR.PATCH)
- Changelog maintenance
- Migration scripts for breaking changes
- Backward compatibility considerations

#### Deployment Pipeline
1. **Staging Deployment**: Test in staging environment
2. **Security Review**: Final security check
3. **Performance Testing**: Load and stress testing
4. **Production Deployment**: Gradual rollout
5. **Monitoring**: Post-deployment monitoring

## Support & Communication

### Getting Help
- **GitHub Issues**: For bugs and feature requests
- **Discussions**: For questions and general discussion
- **Discord**: Real-time chat with maintainers
- **Email**: security@syndicatevault.com for security issues

### Response Times
- **Critical Security Issues**: 4 hours
- **Bug Reports**: 48 hours
- **Feature Requests**: 1 week
- **General Questions**: 72 hours

## Recognition

### Contributors
All contributors are recognized in:
- README.md contributors section
- Release notes for significant contributions
- Annual contributor appreciation

### Maintainers
Core maintainers have additional responsibilities:
- Code review and approval
- Release management
- Security oversight
- Community management

---

Thank you for contributing to Syndicate Vault! Your efforts help make this project better for everyone.