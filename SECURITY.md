# Security Policy

## Overview

Syndicate Vault implements a comprehensive security model designed to protect sensitive data and ensure proper access control in a multi-tenant environment.

## Security Architecture

### Authentication & Authorization

#### Multi-Factor Authentication
- **Primary**: Email/password authentication via Supabase Auth
- **Secondary**: Magic link authentication for passwordless access
- **Invite-Only**: Registration requires valid invite codes

#### Role-Based Access Control (RBAC)
- **Admin**: Full system access, user management, space administration
- **Member**: Limited access to personal spaces and approved common spaces
- **Pending**: Restricted access until admin approval

#### Session Management
- JWT tokens managed by Supabase Auth
- Automatic session refresh
- Secure cookie configuration
- Session invalidation on logout

### Data Protection

#### Row Level Security (RLS)
All database tables implement comprehensive RLS policies:

```sql
-- Example: Items table policy
CREATE POLICY "Users can view items in accessible spaces" ON items
  FOR SELECT USING (
    deleted_at IS NULL AND
    EXISTS (
      SELECT 1 FROM spaces s 
      WHERE s.id = space_id 
        AND s.deleted_at IS NULL 
        AND (
          (s.type = 'personal' AND s.owner_id = auth.uid()) OR
          (s.type = 'common' AND s.is_public = true AND 
           EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND status = 'approved'))
        )
    )
  );
```

#### Data Isolation
- **Personal Spaces**: Accessible only by owner
- **Common Spaces**: Accessible by approved users only
- **Admin Oversight**: Admins can access all data for moderation

#### Soft Delete
- Items, spaces, and categories use soft delete
- Data recovery possible for accidental deletions
- Permanent deletion requires admin action

### Input Validation & Sanitization

#### Server-Side Validation
All API endpoints use Zod schemas for validation:

```typescript
export const createItemSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().max(50000),
  url: z.string().url().optional(),
  type: z.enum(["bookmark", "note", "file", "snippet"]),
  tags: z.array(z.string()).max(20),
})
```

#### Content Sanitization
- HTML content sanitized with DOMPurify
- File uploads validated for type and content
- URL validation prevents malicious redirects
- Tag normalization prevents injection

#### File Upload Security
- MIME type validation
- File signature verification
- Virus scanning for suspicious patterns
- Size limits per file type
- Secure filename generation

### Rate Limiting

#### Tiered Rate Limits
- **Authentication**: 5 attempts per 15 minutes
- **API Calls**: 100 requests per minute
- **File Uploads**: 10 uploads per hour
- **Search**: 50 queries per minute
- **Bulk Operations**: 5 operations per 5 minutes

#### Implementation
```typescript
export const rateLimits = {
  auth: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(5, "15 m"),
  }),
  api: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(100, "1 m"),
  }),
}
```

### CSRF Protection

#### Token-Based Protection
- CSRF tokens for all state-changing operations
- Secure token generation using crypto.randomBytes
- Constant-time comparison to prevent timing attacks
- Automatic token rotation

#### Implementation
```typescript
export class CSRFProtection {
  static validateToken(requestToken: string): boolean {
    const cookieToken = this.getToken()
    return crypto.timingSafeEqual(
      Buffer.from(cookieToken, 'hex'),
      Buffer.from(requestToken, 'hex')
    )
  }
}
```

### Audit & Monitoring

#### Comprehensive Logging
- All user actions logged with context
- IP address and user agent tracking
- Request/response correlation IDs
- Performance metrics collection

#### Security Event Monitoring
- Failed authentication attempts
- Privilege escalation attempts
- Suspicious file uploads
- Unusual access patterns

#### Activity Log Structure
```typescript
interface ActivityLog {
  user_id: string
  action: string
  resource_type: string
  resource_id?: string
  details?: Record<string, any>
  ip_address?: string
  user_agent?: string
  session_id?: string
  request_id?: string
  created_at: string
}
```

## Security Best Practices

### For Developers

#### Code Security
1. **Input Validation**: Always validate and sanitize user inputs
2. **Output Encoding**: Encode data before rendering in UI
3. **Error Handling**: Don't expose sensitive information in errors
4. **Secrets Management**: Use environment variables for sensitive data
5. **Dependency Updates**: Regularly update dependencies for security patches

#### Database Security
1. **RLS Policies**: Test all policies thoroughly
2. **Least Privilege**: Grant minimum necessary permissions
3. **Query Optimization**: Prevent SQL injection through parameterized queries
4. **Backup Security**: Encrypt database backups

#### API Security
1. **Authentication**: Verify user identity on every request
2. **Authorization**: Check permissions before data access
3. **Rate Limiting**: Implement appropriate limits for all endpoints
4. **HTTPS Only**: Force secure connections in production

### For Administrators

#### User Management
1. **Regular Audits**: Review user accounts and permissions monthly
2. **Invite Code Management**: Rotate invite codes regularly
3. **Suspicious Activity**: Monitor for unusual access patterns
4. **Account Cleanup**: Remove inactive or suspicious accounts

#### System Monitoring
1. **Log Review**: Regularly review security and activity logs
2. **Performance Monitoring**: Watch for unusual resource usage
3. **Backup Verification**: Test backup restoration procedures
4. **Security Updates**: Apply security patches promptly

## Incident Response

### Security Incident Classification

#### Critical (P0)
- Data breach or unauthorized access
- System compromise
- Authentication bypass
- Privilege escalation

#### High (P1)
- Failed authentication spikes
- Suspicious file uploads
- Unusual access patterns
- Performance degradation

#### Medium (P2)
- Policy violations
- Failed operations
- Configuration issues

#### Low (P3)
- General errors
- Performance warnings
- Informational events

### Response Procedures

#### Immediate Actions (0-1 hour)
1. **Assess Impact**: Determine scope and severity
2. **Contain Threat**: Block malicious IPs, suspend accounts
3. **Preserve Evidence**: Capture logs and system state
4. **Notify Stakeholders**: Alert admin team

#### Investigation (1-24 hours)
1. **Root Cause Analysis**: Identify vulnerability or attack vector
2. **Impact Assessment**: Determine data exposure or system damage
3. **Evidence Collection**: Gather detailed forensic information
4. **Patch Development**: Create fixes for identified vulnerabilities

#### Recovery (24-72 hours)
1. **System Restoration**: Restore from clean backups if needed
2. **Security Patches**: Deploy fixes and security updates
3. **User Communication**: Notify affected users if required
4. **Monitoring Enhancement**: Improve detection capabilities

#### Post-Incident (1-2 weeks)
1. **Lessons Learned**: Document findings and improvements
2. **Policy Updates**: Revise security policies and procedures
3. **Training**: Update team training based on incident
4. **Testing**: Verify fixes and conduct security testing

## Compliance & Standards

### Data Protection
- **Encryption**: Data encrypted in transit and at rest
- **Access Controls**: Strict access control implementation
- **Data Retention**: Configurable retention policies
- **Right to Deletion**: User data deletion capabilities

### Security Standards
- **OWASP Top 10**: Protection against common vulnerabilities
- **Secure Coding**: Following secure development practices
- **Regular Testing**: Automated security testing in CI/CD
- **Penetration Testing**: Regular third-party security assessments

## Reporting Security Issues

### Contact Information
- **Email**: security@syndicatevault.com
- **Response Time**: 24 hours for critical issues
- **Encryption**: Use PGP key for sensitive reports

### Required Information
1. **Vulnerability Description**: Clear description of the issue
2. **Reproduction Steps**: Detailed steps to reproduce
3. **Impact Assessment**: Potential impact and affected systems
4. **Proof of Concept**: Safe demonstration if applicable

### Responsible Disclosure
- **Coordination**: Work with our team before public disclosure
- **Timeline**: 90-day disclosure timeline for non-critical issues
- **Recognition**: Security researcher acknowledgment program
- **Bounty Program**: Rewards for qualifying vulnerability reports

## Security Checklist

### Development
- [ ] Input validation implemented
- [ ] Output encoding applied
- [ ] Authentication required
- [ ] Authorization checked
- [ ] Rate limiting configured
- [ ] Error handling secure
- [ ] Logging implemented
- [ ] Tests written

### Deployment
- [ ] HTTPS enforced
- [ ] Environment variables secured
- [ ] Database access restricted
- [ ] Monitoring configured
- [ ] Backups encrypted
- [ ] Security headers set
- [ ] Rate limits active
- [ ] Audit logging enabled

### Operations
- [ ] Regular security reviews
- [ ] Dependency updates
- [ ] Log monitoring
- [ ] Incident response plan
- [ ] Backup testing
- [ ] Access reviews
- [ ] Training completed
- [ ] Documentation updated

---

**Last Updated**: December 2024  
**Version**: 1.0  
**Next Review**: March 2025