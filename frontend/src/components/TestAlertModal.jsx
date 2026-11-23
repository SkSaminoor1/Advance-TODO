import React, { useState } from 'react';
import { X, Sparkles, Bell, Volume2, PlusCircle, Check } from 'lucide-react';
import { playAlertChime } from '../utils/sound';

export default function TestAlertModal({ isOpen, onClose, onCreateTestTask, onTriggerSimulatedAlert }) {
  const [created, setCreated] = useState(false);
  const [simulated, setSimulated] = useState(false);

  if (!isOpen) return null;

  const handleCreateTask = async () => {
    await onCreateTestTask();
    setCreated(true);
    setTimeout(() => setCreated(false), 3000);
  };

  const handleSimulate = () => {
    playAlertChime();
    onTriggerSimulatedAlert();
    setSimulated(true);
    setTimeout(() => setSimulated(false), 3000);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog test-modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="test-modal-header-icon">
            <Sparkles size={20} />
            <h3>1-Hour Notification Test Center</h3>
          </div>
          <button className="btn-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="test-modal-body">
          <p className="test-modal-desc">
            The application checks tasks every minute. If any active task is <strong>between 55 and 60 minutes away</strong> from its deadline, it triggers a native browser notification, audio chime, and top banner. Test it using either option below:
          </p>

          <div className="test-options-grid">
            {/* Option A: Create real task due in 57 mins */}
            <div className="test-option-card">
              <div className="test-option-icon">
                <PlusCircle size={24} className="text-indigo-600" />
              </div>
              <h4>Option 1: Add Real Task (Due in 57 mins)</h4>
              <p>
                Creates a task scheduled for <strong>57 minutes from now</strong> in the database. The client-side interval will detect it and fire the notification workflow.
              </p>
              <button 
                className={`btn btn-block ${created ? 'btn-success' : 'btn-primary'}`}
                onClick={handleCreateTask}
              >
                {created ? (
                  <>
                    <Check size={16} />
                    <span>Task Created! Watch Alert</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>Create 57m Task Now</span>
                  </>
                )}
              </button>
            </div>

            {/* Option B: Direct Simulation */}
            <div className="test-option-card">
              <div className="test-option-icon">
                <Volume2 size={24} className="text-amber-600" />
              </div>
              <h4>Option 2: Direct Audio & Banner Test</h4>
              <p>
                Instantly fires the Web Audio chime, native HTML5 browser alert (if granted), and React in-app urgent notification banner.
              </p>
              <button 
                className={`btn btn-block ${simulated ? 'btn-success' : 'btn-warning'}`}
                onClick={handleSimulate}
              >
                {simulated ? (
                  <>
                    <Check size={16} />
                    <span>Triggered! Chime Played</span>
                  </>
                ) : (
                  <>
                    <Bell size={16} />
                    <span>Fire Immediate Alert</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
