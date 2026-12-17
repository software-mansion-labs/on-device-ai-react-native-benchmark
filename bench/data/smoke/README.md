# Smoke inputs (one small model and input per task family)

Fixed inputs, one per family, used by every adapter's `smokeInput`.

| File | Family | Source / licence | Expected |
|---|---|---|---|
| `question.txt` | llm, structured | ours | answer mentions "Paris" |
| `person-text-09633b5033c39b07.jpg` | vlm, vision, OCR, face | TextVQA image id `09633b5033c39b07` (Open Images, CC BY 2.0); three ice-hockey players, jersey numbers 15 / 9 / 28, visible brand text "Reebok", "Easton" | ≥1 person detected; OCR finds a number or "Reebok"; VLM mentions hockey/players |
| `librispeech-1188-133604-0022-16k.wav` | stt, stt-live | LibriSpeech test-clean `1188-133604-0022` (CC BY 4.0), 9.63 s, converted with ffmpeg to 16 kHz mono s16 WAV | transcript contains "conquer" |
| `librispeech-1188-133604-0022.txt` | stt reference | LibriSpeech transcript | – |
| `tts-sentence.txt` | tts | ours | playable WAV, >1 s |
| `embed-pair.txt` | embed | ours, two paraphrases | cosine similarity > 0.5 |
