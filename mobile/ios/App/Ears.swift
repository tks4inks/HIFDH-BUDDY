import AVFoundation
import Speech

/// Speech to text for the quiz, in Arabic or English.
@MainActor
final class Ears {
    private let tell: (String, String) -> Void
    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var turn = 0

    init(_ tell: @escaping (String, String) -> Void) { self.tell = tell }

    func start(_ lang: String) {
        close()
        turn += 1
        let mine = turn
        Task {
            let speech = await withCheckedContinuation { c in SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0 == .authorized) } }
            let mic = await withCheckedContinuation { c in AVAudioSession.sharedInstance().requestRecordPermission { c.resume(returning: $0) } }
            guard mine == turn else { return }
            guard speech, mic else { return tell("error", "not-allowed") }
            guard let r = SFSpeechRecognizer(locale: Locale(identifier: lang)) else { return tell("error", "language-not-supported") }
            guard r.isAvailable else { return tell("error", "network") }
            do { try listen(r, mine) } catch { close(); tell("error", "audio-capture") }
        }
    }

    func stop() {
        engine.stop()
        request?.endAudio()
    }

    private func listen(_ r: SFSpeechRecognizer, _ mine: Int) throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.record, mode: .measurement, options: .duckOthers)
        try session.setActive(true, options: .notifyOthersOnDeactivation)
        let q = SFSpeechAudioBufferRecognitionRequest()
        q.shouldReportPartialResults = true
        request = q
        let input = engine.inputNode, format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0 else { throw CocoaError(.featureUnsupported) }
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { b, _ in q.append(b) }
        engine.prepare()
        try engine.start()
        task = r.recognitionTask(with: q) { [weak self] result, error in
            let text = result?.bestTranscription.formattedString, over = result?.isFinal ?? false || error != nil
            Task { @MainActor in
                guard let self, mine == self.turn else { return }
                if let text, !text.isEmpty { self.tell("result", text) }
                if over { self.close(); self.tell("end", "") }
            }
        }
    }

    private func close() {
        turn += 1
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        task?.cancel()
        task = nil
        request = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
