import React, { useState } from 'react';
import {
  Mail,
  Send,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Building2,
  User,
} from 'lucide-react';
import { api } from '../api/client';

export default function ContactUsView({ user }) {
  const isOrg = user?.profile?.account_type === 'ORGANIZATION';
  const orgName = user?.profile?.organization?.name || '';
  const defaultName = user?.first_name
    ? `${user.first_name} ${user.last_name || ''}`.trim()
    : user?.username || '';

  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(user?.email || '');
  const [category, setCategory] = useState('General Inquiry');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      setError('Please fill in all required fields.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitContactQuery({
        name: name.trim(),
        email: email.trim(),
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSuccess(res.message || 'Your query has been sent to the SuperAdmin!');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err.message || 'Failed to submit your query. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="contact-page-container">
      <div className="contact-grid">
        {/* Left Info Card */}
        <div className="contact-info-card">
          <div className="about-eyebrow">
            <MessageSquare size={14} />
            <span>Direct Support &amp; Inquiries</span>
          </div>
          <h2>Contact BeforTym</h2>
          <p className="contact-info-desc">
            Have a question, feature request, organization onboarding inquiry, or feedback? Submit
            your query here and the platform <strong>SuperAdmin</strong> will receive an instant
            notification and review it directly.
          </p>

          <div className="contact-account-pill">
            {isOrg ? <Building2 size={16} /> : <User size={16} />}
            <div>
              <strong>
                {user
                  ? isOrg
                    ? `Organization: ${orgName}`
                    : 'Personal Account'
                  : 'Guest Visitor'}
              </strong>
              <span>
                {user ? `Submitting as @${user.username}` : 'Pre-login inquiry to SuperAdmin'}
              </span>
            </div>
          </div>

          <div className="contact-direct-meta">
            <div>
              <Mail size={15} />
              <span>sksaminoor25@gmail.com</span>
            </div>
          </div>
        </div>

        {/* Right Query Form Card */}
        <div className="contact-form-card">
          <h3>Send a Query to SuperAdmin</h3>

          {error && (
            <div className="auth-alert error" style={{ marginTop: '0.75rem' }}>
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="auth-alert success" style={{ marginTop: '0.75rem' }}>
              <CheckCircle2 size={18} />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="contact-form">
            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="contact-name">
                  Your Name <span className="required">*</span>
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div className="form-group">
                <label htmlFor="contact-email">
                  Email Address <span className="required">*</span>
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="contact-category">Query Category</label>
                <select
                  id="contact-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="role-select"
                >
                  <option value="General Inquiry">General Inquiry</option>
                  <option value="Organization Support">Organization Support</option>
                  <option value="Bug Report">Bug Report</option>
                  <option value="Feature Request">Feature Request</option>
                  <option value="Feedback">Feedback</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="contact-subject">
                  Subject <span className="required">*</span>
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your query"
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="contact-message">
                Message / Details <span className="required">*</span>
              </label>
              <textarea
                id="contact-message"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your question, issue, or feedback in detail..."
              />
            </div>

            <div className="contact-submit-row">
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Send size={15} />
                <span>{submitting ? 'Sending Query...' : 'Submit Query'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
