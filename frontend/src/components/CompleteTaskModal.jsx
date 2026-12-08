import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  CheckCircle2, 
  AlertCircle, 
  ImagePlus, 
  Trash2, 
  Calendar, 
  FileImage, 
  Maximize2,
  Check,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { formatDateTime } from '../utils/dateUtils';

export default function CompleteTaskModal({ 
  isOpen, 
  onClose, 
  onConfirm, 
  task 
}) {
  const [proofImage, setProofImage] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [proofFileName, setProofFileName] = useState('');
  const [proofFileSize, setProofFileSize] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [viewOriginalLightbox, setViewOriginalLightbox] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setProofImage('');
      setProofFile(null);
      setProofFileName('');
      setProofFileSize('');
      setError('');
      setSubmitting(false);
      setViewOriginalLightbox(false);
    }
  }, [isOpen, task]);

  if (!isOpen || !task) return null;

  const isProofRequired = Boolean(task.requires_proof_image || task.image);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('Proof image is too large (maximum 5MB). Please choose a smaller image.');
      return;
    }

    setError('');
    setProofFile(file);
    setProofFileName(file.name);
    setProofFileSize((file.size / 1024).toFixed(1) + ' KB');

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      setProofImage(uploadEvent.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveProof = () => {
    setProofImage('');
    setProofFile(null);
    setProofFileName('');
    setProofFileSize('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleConfirmSubmit = async () => {
    if (isProofRequired && !proofFile) {
      setError('A proof-of-work image is required before completing this task.');
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm(task.id, proofFile || null);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to finish task. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog complete-task-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header complete-modal-header">
          <div className="complete-modal-heading">
            <div className="complete-icon-badge">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h3>Mark Task as Complete?</h3>
              <p className="modal-header-sub">
                {isProofRequired
                  ? 'Upload a proof-of-work image to complete this task'
                  : 'Confirm completion and optionally submit proof of work'}
              </p>
            </div>
          </div>
          <button className="btn-close" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="modal-error">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <div className="complete-modal-body">
          {/* Task Info Summary Box */}
          <div className="complete-task-summary">
            <div className="complete-task-row">
              <span className={`priority-badge priority-${task.priority?.toLowerCase()}`}>
                {task.priority} Priority
              </span>
              {task.deadline && (
                <span className="complete-task-deadline">
                  <Calendar size={13} />
                  <span>{formatDateTime(task.deadline)}</span>
                </span>
              )}
            </div>
            <h4 className="complete-task-title">{task.title}</h4>
            {task.description && (
              <p className="complete-task-desc">{task.description}</p>
            )}
          </div>

          {/* Original Task Reference Image (if uploaded during task creation) */}
          {task.image && (
            <div className="original-task-image-box">
              <div className="original-image-header">
                <FileImage size={15} className="text-indigo-600" />
                <span className="original-image-label">Original Task Requirement Image</span>
              </div>
              <div 
                className="original-image-preview-wrap"
                onClick={() => setViewOriginalLightbox(true)}
                title="Click to view original task requirement image"
              >
                <img src={task.image} alt="Original task requirement" className="original-thumb" />
                <div className="original-image-overlay">
                  <Maximize2 size={14} />
                  <span>View Original Image</span>
                </div>
              </div>
            </div>
          )}

          {/* Proof of Work Upload Section */}
          <div className="proof-upload-section">
            <div className="proof-section-header">
              <label className="form-label-title proof-label">
                <ShieldCheck size={16} className="text-emerald-600" />
                <span>Proof of Work Attachment ({isProofRequired ? 'Required' : 'Optional'})</span>
              </label>
              <span className={`proof-optional-tag ${isProofRequired ? 'proof-required-tag' : ''}`}>
                {isProofRequired ? 'Required Submission' : 'Optional Submission'}
              </span>
            </div>
            <p className="proof-section-desc">
              Upload a completion photo, screenshot, or receipt confirming that the work is completed.
            </p>

            {!proofImage ? (
              <div 
                className="image-upload-dropzone proof-dropzone"
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
              >
                <input 
                  type="file"
                  ref={fileInputRef}
                  onChange={handleImageChange}
                  accept="image/png, image/jpeg, image/webp, image/gif"
                  style={{ display: 'none' }}
                />
                <div className="upload-dropzone-content">
                  <div className="upload-icon-circle proof-icon-circle">
                    <ImagePlus size={20} />
                  </div>
                  <div>
                    <span className="upload-main-text">Upload Proof of Work Image</span>
                    <span className="upload-sub-text">PNG, JPG, WEBP, or GIF up to 5MB</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="image-preview-card proof-preview-card">
                <div className="image-preview-thumb-wrap">
                  <img src={proofImage} alt="Proof of work preview" className="image-preview-thumb" />
                </div>
                <div className="image-preview-info">
                  <span className="image-file-name proof-file-title">
                    <Check size={14} className="text-emerald-600 inline mr-1" />
                    {proofFileName || 'Proof of Work Image'}
                  </span>
                  {proofFileSize && <span className="image-file-size">{proofFileSize}</span>}
                </div>
                <button 
                  type="button" 
                  className="btn-remove-image" 
                  onClick={handleRemoveProof}
                  title="Remove proof image"
                >
                  <Trash2 size={15} />
                  <span>Remove</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Modal Actions */}
        <div className="modal-actions complete-modal-actions">
          <button 
            type="button" 
            className="btn btn-secondary" 
            onClick={onClose}
            disabled={submitting}
          >
            No, Keep Active
          </button>
          <button 
            type="button" 
            className="btn btn-success complete-confirm-btn" 
            onClick={handleConfirmSubmit}
            disabled={submitting || (isProofRequired && !proofFile)}
          >
            {submitting ? (
              <span className="spinner-sm"></span>
            ) : (
              <>
                <Check size={17} strokeWidth={2.5} />
                <span>Yes, Finish Task</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Lightbox for Original Image Preview */}
      {viewOriginalLightbox && task.image && (
        <div className="modal-backdrop lightbox-backdrop" onClick={() => setViewOriginalLightbox(false)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button className="lightbox-close-btn" onClick={() => setViewOriginalLightbox(false)}>
              <X size={20} />
            </button>
            <img src={task.image} alt="Original task requirement in full size" className="lightbox-img" />
            <span className="lightbox-caption">Original Task Requirement: {task.title}</span>
          </div>
        </div>
      )}
    </div>
  );
}
