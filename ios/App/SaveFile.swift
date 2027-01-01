import Foundation

/// 기록과 설정을 앱 폴더의 파일 하나에 저장한다.
final class SaveFile {
    private let url: URL
    private var items: [String: String]

    init() {
        let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        url = folder.appendingPathComponent("save.json")
        items = (try? JSONDecoder().decode([String: String].self, from: Data(contentsOf: url))) ?? [:]
    }

    func set(_ key: String, _ value: String) {
        guard items[key] != value else { return }
        items[key] = value
        if let data = try? JSONEncoder().encode(items) { try? data.write(to: url, options: .atomic) }
    }

    var json: String {
        (try? JSONEncoder().encode(items)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
    }
}
