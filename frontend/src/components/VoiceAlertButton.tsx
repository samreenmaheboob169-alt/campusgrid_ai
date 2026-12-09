import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { LANGUAGE_LABELS, LanguageCode, useLanguage } from '../i18n/LanguageContext';

interface VoiceAlertButtonProps {
  text: string;
  lang?: LanguageCode;
  label?: string;
}

export const VoiceAlertButton: React.FC<VoiceAlertButtonProps> = ({ text, lang, label }) => {
  const { language, t } = useLanguage();
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const targetLang = lang || language;

  const handleSpeak = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = LANGUAGE_LABELS[targetLang].speechLang;
        utter.rate = 0.95;
        utter.onstart = () => setSpeaking(true);
        utter.onend = () => setSpeaking(false);
        utter.onerror = () => {
          setSpeaking(false);
          setNotice(`Voice output (${LANGUAGE_LABELS[targetLang].native}): ${text.slice(0, 72)}...`);
          setTimeout(() => setNotice(null), 4000);
        };
        window.speechSynthesis.speak(utter);
        setNotice(`Playing ${LANGUAGE_LABELS[targetLang].native} voice alert`);
        setTimeout(() => setNotice(null), 3500);
      } catch {
        setNotice(`Voice preview (${LANGUAGE_LABELS[targetLang].native})`);
        setTimeout(() => setNotice(null), 3500);
      }
    } else {
      setNotice(`Voice alert queued (${LANGUAGE_LABELS[targetLang].native})`);
      setTimeout(() => setNotice(null), 3500);
    }
  };

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleSpeak}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
          speaking
            ? 'border-teal-500 bg-teal-600 text-white'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        <Volume2 className={`h-3.5 w-3.5 ${speaking ? 'animate-pulse' : 'text-teal-600'}`} />
        {label || t('notifications.voiceAlert')}
      </button>
      {notice ? <span className="text-[11px] text-teal-700">{notice}</span> : null}
    </div>
  );
};
