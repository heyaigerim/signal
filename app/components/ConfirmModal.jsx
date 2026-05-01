import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function ConfirmModal({ isOpen, firmName, contactName, onConfirm, onCancel }) {
  const [step,  setStep]  = useState(1);
  const [typed, setTyped] = useState('');

  const close = () => { setStep(1); setTyped(''); onCancel(); };
  const confirm = () => { if (typed !== 'CONFIRM') return; setStep(1); setTyped(''); onConfirm(); };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={close} />
          <motion.div
            className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 border border-red-100"
            initial={{ scale: 0.93, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.93, opacity: 0 }}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-red-50 border border-red-100 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h2 className="text-[15px] font-semibold text-gray-900">Irreversible Action</h2>
            </div>

            {step === 1 ? (
              <>
                <p className="text-[13px] text-gray-600 mb-1.5">
                  You are about to send an email to <span className="font-semibold text-gray-900">{contactName}</span> at{' '}
                  <span className="font-semibold text-gray-900">{firmName}</span>.
                </p>
                <p className="text-[13px] font-medium text-red-500 mb-5">This cannot be undone.</p>
                <div className="flex gap-2">
                  <button onClick={close} className="btn-secondary flex-1">Cancel</button>
                  <button onClick={() => setStep(2)} className="btn-danger flex-1">I understand, continue</button>
                </div>
              </>
            ) : (
              <>
                <p className="text-[13px] text-gray-500 mb-3">
                  Type <span className="font-mono font-bold text-red-500">CONFIRM</span> to unlock send:
                </p>
                <input
                  type="text" value={typed} onChange={e => setTyped(e.target.value)} placeholder="Type CONFIRM"
                  autoFocus className="input-light font-mono mb-4 border-red-200 focus:border-red-400"
                  onKeyDown={e => { if (e.key === 'Enter' && typed === 'CONFIRM') confirm(); }}
                />
                <div className="flex gap-2">
                  <button onClick={close} className="btn-secondary flex-1">Cancel</button>
                  <button onClick={confirm} disabled={typed !== 'CONFIRM'} className="btn-danger flex-1">Send Email</button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
