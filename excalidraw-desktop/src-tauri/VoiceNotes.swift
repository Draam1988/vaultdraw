import AVFoundation
import Foundation
import Speech

enum VoiceNoteError: String, Error {
    case unsupportedLanguage
    case unsupportedSystem
    case modelUnavailable
}

@available(macOS 26.0, *)
func transcribe(_ url: URL, language: String) async throws -> String {
    guard let locale = await DictationTranscriber.supportedLocale(equivalentTo: Locale(identifier: language)) else {
        throw VoiceNoteError.unsupportedLanguage
    }
    let transcriber = DictationTranscriber(locale: locale, preset: .longDictation)
    let modules = [transcriber]
    if let request = try await AssetInventory.assetInstallationRequest(supporting: modules) {
        do {
            try await request.downloadAndInstall()
        } catch {
            throw VoiceNoteError.modelUnavailable
        }
    }

    let audio = try AVAudioFile(forReading: url)
    let analyzer = SpeechAnalyzer(modules: modules)
    async let transcript: String = {
        var result = ""
        for try await phrase in transcriber.results where phrase.isFinal {
            let text = String(phrase.text.characters)
            if !result.isEmpty, let start = text.first, !start.isWhitespace,
               let end = result.last, !end.isWhitespace {
                result.append(" ")
            }
            result.append(text)
        }
        return result.trimmingCharacters(in: .whitespacesAndNewlines)
    }()
    if let end = try await analyzer.analyzeSequence(from: audio) {
        try await analyzer.finalizeAndFinish(through: end)
    } else {
        await analyzer.cancelAndFinishNow()
    }
    return try await transcript
}

@main
struct VoiceNotes {
    static func main() async {
        let args = CommandLine.arguments
        guard args.count >= 3 else { exit(2) }
        let url = URL(fileURLWithPath: args[2])
        do {
            switch args[1] {
            case "duration":
                let audio = try AVAudioFile(forReading: url)
                print(Double(audio.length) / audio.fileFormat.sampleRate)
            case "transcribe":
                guard #available(macOS 26.0, *) else { throw VoiceNoteError.unsupportedSystem }
                guard args.count == 4 else { exit(2) }
                print(try await transcribe(url, language: args[3]))
            default:
                exit(2)
            }
        } catch {
            if let error = error as? VoiceNoteError {
                fputs(error.rawValue, stderr)
            } else {
                fputs(error.localizedDescription, stderr)
            }
            exit(1)
        }
    }
}
