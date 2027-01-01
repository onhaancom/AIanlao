import { useCallback, useEffect, useRef, useState } from 'react';

export function useSpeech() {
  const [supported, setSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimText, setInterimText] = useState('');

  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const initialTimerRef = useRef(null);
  const finalBufferRef = useRef('');
  const interimBufferRef = useRef('');
  const deliveredRef = useRef(false);
  const onResultRef = useRef(null);
  const onErrorRef = useRef(null);

  const clearTimers = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (initialTimerRef.current) {
      clearTimeout(initialTimerRef.current);
      initialTimerRef.current = null;
    }
  };

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      setSupported(true);
    }
    return () => {
      clearTimers();
      recognitionRef.current?.abort?.();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  const finalizeAndDeliver = useCallback(() => {
    if (deliveredRef.current) return;
    deliveredRef.current = true;
    clearTimers();
    const combined = `${finalBufferRef.current} ${interimBufferRef.current}`.replace(/\s+/g, ' ').trim();
    finalBufferRef.current = '';
    interimBufferRef.current = '';
    setInterimText('');
    setIsListening(false);
    try {
      recognitionRef.current?.stop?.();
    } catch {
      // ignore
    }
    if (combined) {
      onResultRef.current?.(combined);
    } else {
      onErrorRef.current?.('Chưa nghe thấy bác nói gì. Bác bấm nút micro và thử nói chậm rãi lại nhé!');
    }
  }, []);

  const startListening = useCallback(
    (onResult, onError, options = {}) => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        onError?.('Trình duyệt chưa hỗ trợ micro trực tiếp. Bác có thể gõ câu hỏi ạ!');
        return;
      }

      // Generous timings for elderly users: 3.5s pause between phrases, 12s to start speaking
      const silenceMs = options.silenceMs ?? 3500;
      const initialWaitMs = options.initialWaitMs ?? 12000;

      onResultRef.current = onResult;
      onErrorRef.current = onError;
      finalBufferRef.current = '';
      interimBufferRef.current = '';
      deliveredRef.current = false;
      setInterimText('');
      clearTimers();

      try {
        const recognition = new SpeechRecognition();
        recognition.lang = 'vi-VN';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
          setIsListening(true);
          initialTimerRef.current = setTimeout(() => {
            finalizeAndDeliver();
          }, initialWaitMs);
        };

        recognition.onresult = (event) => {
          if (initialTimerRef.current) {
            clearTimeout(initialTimerRef.current);
            initialTimerRef.current = null;
          }

          let newFinal = '';
          let newInterim = '';
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) newFinal += `${res[0].transcript} `;
            else newInterim += `${res[0].transcript} `;
          }
          finalBufferRef.current = newFinal.trim();
          interimBufferRef.current = newInterim.trim();
          const live = `${finalBufferRef.current} ${interimBufferRef.current}`.replace(/\s+/g, ' ').trim();
          setInterimText(live);

          // Reset silence timer after every word so user can pause to think
          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = setTimeout(() => {
            finalizeAndDeliver();
          }, silenceMs);
        };

        recognition.onerror = (event) => {
          // Ignore harmless no-speech when we have our own initial timer
          if (event?.error === 'no-speech' && !deliveredRef.current) {
            finalizeAndDeliver();
            return;
          }
          if (event?.error === 'aborted') return;
          clearTimers();
          setIsListening(false);
          setInterimText('');
          if (!deliveredRef.current) {
            deliveredRef.current = true;
            onErrorRef.current?.('Không nghe rõ giọng nói. Bác thử bấm lại nhé!');
          }
        };

        recognition.onend = () => {
          if (!deliveredRef.current) {
            finalizeAndDeliver();
          } else {
            setIsListening(false);
            setInterimText('');
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        clearTimers();
        setIsListening(false);
        onError?.('Không thể khởi động micro lúc này.');
      }
    },
    [finalizeAndDeliver]
  );

  const stopListening = useCallback(() => {
    finalizeAndDeliver();
  }, [finalizeAndDeliver]);

  const speak = useCallback((text, rate = 0.92) => {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'vi-VN';
    utterance.rate = rate;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  const speakSlow = useCallback((text) => speak(text, 0.72), [speak]);

  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  return {
    supported,
    isListening,
    isSpeaking,
    interimText,
    startListening,
    stopListening,
    speak,
    speakSlow,
    stopSpeaking,
  };
}
