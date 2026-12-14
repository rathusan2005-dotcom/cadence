import Foundation
import OSAKit
import Darwin
import CoreAudio

// MARK: - Process Check (Pure Kernel Syscall, Zero LaunchServices IPC)

/// Returns true iff macOS Music.app is currently running.
/// Uses Darwin's proc_listallpids + proc_pidpath directly (no pgrep spawn, no NSWorkspace/LaunchServices).
func isMusicRunning() -> Bool {
    let estimatedCount = proc_listallpids(nil, 0)
    guard estimatedCount > 0 else { return false }

    let capacity = Int(estimatedCount) + 64
    var pids = [pid_t](repeating: 0, count: capacity)
    let pidsReturned = pids.withUnsafeMutableBufferPointer { buf -> Int32 in
        guard let base = buf.baseAddress else { return 0 }
        return proc_listallpids(base, Int32(buf.count * MemoryLayout<pid_t>.stride))
    }
    guard pidsReturned > 0 else { return false }

    let count = min(Int(pidsReturned), pids.count)
    // PROC_PIDPATHINFO_MAXSIZE is 4 * MAXPATHLEN = 4096
    var pathBuf = [CChar](repeating: 0, count: 4096)

    for i in 0..<count {
        let pid = pids[i]
        if pid <= 0 { continue }
        let len = proc_pidpath(pid, &pathBuf, UInt32(pathBuf.count))
        if len > 0 {
            let path = String(cString: pathBuf)
            if path.hasSuffix("/Music.app/Contents/MacOS/Music") {
                return true
            }
        }
    }
    return false
}

// MARK: - Thread-Safe NDJSON Output

let outputQueue = DispatchQueue(label: "com.cadence.bridge.stdout")

func emitJSON(_ payload: [String: Any]) {
    outputQueue.async {
        guard JSONSerialization.isValidJSONObject(payload),
              let data = try? JSONSerialization.data(withJSONObject: payload, options: []) else {
            return
        }
        var line = data
        line.append(0x0A) // newline
        FileHandle.standardOutput.write(line)
    }
}

func emitResponse(id: Any?, ok: Bool, data: Any? = nil, error: String? = nil) {
    var msg: [String: Any] = ["ok": ok]
    if let id = id { msg["id"] = id }
    if let data = data { msg["data"] = data }
    if let error = error { msg["error"] = error }
    emitJSON(msg)
}

// MARK: - OSAKit Execution Engine (In-Process, Zero osascript Subprocesses)

let jxaLanguage = OSALanguage(forName: "JavaScript")
let appleScriptLanguage = OSALanguage(forName: "AppleScript")

let getStateJXASource = """
(() => {
  const music = Application("Music");
  const state = music.playerState();
  let trackInfo = null;
  let currentPlaylistName = null;

  if (state !== "stopped") {
    try {
      const cur = music.currentTrack;
      const artworks = cur.artworks();
      trackInfo = {
        id: cur.persistentID(),
        name: cur.name(),
        artist: cur.artist(),
        album: cur.album(),
        duration: cur.duration(),
        artworkAvailable: artworks.length > 0
      };
    } catch(e) {}
    try {
      const curPlaylist = music.currentPlaylist;
      currentPlaylistName = curPlaylist.name();
    } catch(e) {}
  }

  return JSON.stringify({
    isRunning: true,
    playerState: state,
    position: state !== "stopped" ? music.playerPosition() : 0,
    volume: music.soundVolume(),
    shuffle: music.shuffleEnabled(),
    repeat: music.songRepeat(),
    currentPlaylist: currentPlaylistName,
    track: trackInfo
  });
})()
"""

var compiledGetStateScript: OSAScript? = nil

func getCompiledStateScript() -> OSAScript? {
    if let existing = compiledGetStateScript {
        return existing
    }
    guard let lang = jxaLanguage else { return nil }
    let script = OSAScript(source: getStateJXASource, language: lang)
    var err: NSDictionary?
    if script.compileAndReturnError(&err) {
        compiledGetStateScript = script
        return script
    }
    return nil
}

func executeOSAScript(_ source: String, language: OSALanguage?) -> Result<String, Error> {
    return autoreleasepool {
        guard let lang = language else {
            return .failure(NSError(domain: "CadenceBridge", code: 1, userInfo: [NSLocalizedDescriptionKey: "OSA language unavailable"]))
        }
        let script = OSAScript(source: source, language: lang)
        var err: NSDictionary?
        let descriptor = script.executeAndReturnError(&err)
        if let err = err {
            let msg = (err[OSAScriptErrorMessage] as? String) ?? err.description
            return .failure(NSError(domain: "CadenceBridge", code: 2, userInfo: [NSLocalizedDescriptionKey: msg]))
        }
        let str = descriptor?.stringValue ?? ""
        return .success(str.trimmingCharacters(in: .whitespacesAndNewlines))
    }
}

func executeGetState() -> [String: Any] {
    let nowMs = Int64(Date().timeIntervalSince1970 * 1000)
    if !isMusicRunning() {
        return [
            "isRunning": false,
            "playerState": "stopped",
            "track": NSNull(),
            "position": 0,
            "volume": 0,
            "shuffle": false,
            "repeat": "off",
            "currentPlaylist": NSNull(),
            "timestamp": nowMs
        ]
    }

    return autoreleasepool {
        guard let script = getCompiledStateScript() else {
            return [
                "isRunning": true,
                "playerState": "stopped",
                "track": NSNull(),
                "position": 0,
                "volume": 0,
                "shuffle": false,
                "repeat": "off",
                "currentPlaylist": NSNull(),
                "timestamp": nowMs,
                "error": "Failed to compile JXA getState script"
            ]
        }

        var err: NSDictionary?
        let descriptor = script.executeAndReturnError(&err)
        if let err = err {
            let msg = (err[OSAScriptErrorMessage] as? String) ?? err.description
            return [
                "isRunning": true,
                "playerState": "stopped",
                "track": NSNull(),
                "position": 0,
                "volume": 0,
                "shuffle": false,
                "repeat": "off",
                "currentPlaylist": NSNull(),
                "timestamp": nowMs,
                "error": msg
            ]
        }

        if let raw = descriptor?.stringValue,
           let jsonData = raw.data(using: .utf8),
           var parsed = (try? JSONSerialization.jsonObject(with: jsonData, options: [])) as? [String: Any] {
            parsed["timestamp"] = nowMs
            return parsed
        }

        return [
            "isRunning": true,
            "playerState": "stopped",
            "track": NSNull(),
            "position": 0,
            "volume": 0,
            "shuffle": false,
            "repeat": "off",
            "currentPlaylist": NSNull(),
            "timestamp": nowMs,
            "error": "Failed to parse Music state JSON"
        ]
    }
}

// MARK: - CoreAudio Output Device Enumeration & Switching

func getCoreAudioStringProperty(deviceID: AudioDeviceID, selector: AudioObjectPropertySelector) -> String? {
    var addr = AudioObjectPropertyAddress(
        mSelector: selector,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var cfStr: Unmanaged<CFString>?
    var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
    let status = withUnsafeMutablePointer(to: &cfStr) { ptr in
        AudioObjectGetPropertyData(deviceID, &addr, 0, nil, &size, ptr)
    }
    guard status == noErr, let retained = cfStr else { return nil }
    return retained.takeRetainedValue() as String
}

func deviceHasOutputChannels(_ deviceID: AudioDeviceID) -> Bool {
    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioDevicePropertyStreamConfiguration,
        mScope: kAudioDevicePropertyScopeOutput,
        mElement: kAudioObjectPropertyElementMain
    )
    var size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(deviceID, &addr, 0, nil, &size) == noErr, size > 0 else {
        return false
    }
    let rawPtr = UnsafeMutableRawPointer.allocate(byteCount: Int(size), alignment: MemoryLayout<AudioBufferList>.alignment)
    defer { rawPtr.deallocate() }
    guard AudioObjectGetPropertyData(deviceID, &addr, 0, nil, &size, rawPtr) == noErr else {
        return false
    }
    let bufList = rawPtr.assumingMemoryBound(to: AudioBufferList.self)
    let buffers = UnsafeMutableAudioBufferListPointer(bufList)
    return buffers.contains { $0.mNumberChannels > 0 }
}

func getDeviceTransportName(_ deviceID: AudioDeviceID) -> String {
    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioDevicePropertyTransportType,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var transport: UInt32 = 0
    var size = UInt32(MemoryLayout<UInt32>.size)
    guard AudioObjectGetPropertyData(deviceID, &addr, 0, nil, &size, &transport) == noErr else {
        return "other"
    }
    switch transport {
    case kAudioDeviceTransportTypeBuiltIn:
        return "built-in"
    case kAudioDeviceTransportTypeBluetooth, kAudioDeviceTransportTypeBluetoothLE:
        return "bluetooth"
    case kAudioDeviceTransportTypeUSB:
        return "usb"
    case kAudioDeviceTransportTypeAirPlay:
        return "airplay"
    case kAudioDeviceTransportTypeHDMI, kAudioDeviceTransportTypeDisplayPort:
        return "hdmi"
    case kAudioDeviceTransportTypeVirtual, kAudioDeviceTransportTypeAggregate:
        return "virtual"
    default:
        return "other"
    }
}

func getDefaultOutputDeviceID() -> AudioDeviceID {
    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioHardwarePropertyDefaultOutputDevice,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var deviceID = AudioDeviceID(kAudioObjectUnknown)
    var size = UInt32(MemoryLayout<AudioDeviceID>.size)
    AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size, &deviceID)
    return deviceID
}

func getAllAudioDeviceIDs() -> [AudioDeviceID] {
    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioHardwarePropertyDevices,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size) == noErr, size > 0 else {
        return []
    }
    let count = Int(size) / MemoryLayout<AudioDeviceID>.size
    var devices = [AudioDeviceID](repeating: 0, count: count)
    let status = devices.withUnsafeMutableBufferPointer { buf in
        AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size, buf.baseAddress!)
    }
    return status == noErr ? devices : []
}

func getAudioOutputs() -> [[String: Any]] {
    let defaultID = getDefaultOutputDeviceID()
    let devices = getAllAudioDeviceIDs()
    var results: [[String: Any]] = []

    for deviceID in devices {
        guard deviceHasOutputChannels(deviceID),
              let uid = getCoreAudioStringProperty(deviceID: deviceID, selector: kAudioDevicePropertyDeviceUID),
              let name = getCoreAudioStringProperty(deviceID: deviceID, selector: kAudioDevicePropertyDeviceNameCFString) else {
            continue
        }
        results.append([
            "uid": uid,
            "name": name,
            "transport": getDeviceTransportName(deviceID),
            "selected": deviceID == defaultID
        ])
    }
    return results
}

func setAudioOutput(uid: String) -> Result<[[String: Any]], Error> {
    let devices = getAllAudioDeviceIDs()
    guard let matchID = devices.first(where: {
        deviceHasOutputChannels($0) &&
        getCoreAudioStringProperty(deviceID: $0, selector: kAudioDevicePropertyDeviceUID) == uid
    }) else {
        return .failure(NSError(domain: "CadenceBridge", code: 404, userInfo: [NSLocalizedDescriptionKey: "Audio device not found: \(uid)"]))
    }

    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioHardwarePropertyDefaultOutputDevice,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var targetID = matchID
    let size = UInt32(MemoryLayout<AudioDeviceID>.size)
    let status = AudioObjectSetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, size, &targetID)
    if status != noErr {
        return .failure(NSError(domain: "CadenceBridge", code: Int(status), userInfo: [NSLocalizedDescriptionKey: "Failed to set default output (OSStatus \(status))"]))
    }
    return .success(getAudioOutputs())
}

// MARK: - Request Dispatcher (Runs on Main RunLoop for OSAKit / AppleEvent Safety)

func handleRequest(_ line: String) {
    guard let data = line.data(using: .utf8),
          let req = (try? JSONSerialization.jsonObject(with: data, options: [])) as? [String: Any],
          let cmd = req["cmd"] as? String else {
        emitResponse(id: nil, ok: false, error: "Invalid JSON request")
        return
    }

    let id = req["id"]

    DispatchQueue.main.async {
        switch cmd {
        case "ping":
            emitResponse(id: id, ok: true, data: "pong")

        case "isMusicRunning":
            emitResponse(id: id, ok: true, data: isMusicRunning())

        case "getState":
            emitResponse(id: id, ok: true, data: executeGetState())

        case "runJXA":
            guard let source = req["script"] as? String else {
                emitResponse(id: id, ok: false, error: "Missing script")
                return
            }
            switch executeOSAScript(source, language: jxaLanguage) {
            case .success(let out):
                emitResponse(id: id, ok: true, data: out)
            case .failure(let err):
                emitResponse(id: id, ok: false, error: err.localizedDescription)
            }

        case "runAppleScript":
            guard let source = req["script"] as? String else {
                emitResponse(id: id, ok: false, error: "Missing script")
                return
            }
            switch executeOSAScript(source, language: appleScriptLanguage) {
            case .success(let out):
                emitResponse(id: id, ok: true, data: out)
            case .failure(let err):
                emitResponse(id: id, ok: false, error: err.localizedDescription)
            }

        case "getAudioOutputs":
            emitResponse(id: id, ok: true, data: getAudioOutputs())

        case "setAudioOutput":
            guard let uid = req["uid"] as? String, !uid.isEmpty else {
                emitResponse(id: id, ok: false, error: "Missing uid")
                return
            }
            switch setAudioOutput(uid: uid) {
            case .success(let outputs):
                emitResponse(id: id, ok: true, data: outputs)
            case .failure(let err):
                emitResponse(id: id, ok: false, error: err.localizedDescription)
            }

        default:
            emitResponse(id: id, ok: false, error: "Unknown command: \(cmd)")
        }
    }
}

// MARK: - Distributed Notification Observer (Instant Music.app Push Events)

func sanitizeUserInfo(_ info: [AnyHashable: Any]?) -> [String: Any] {
    guard let info = info else { return [:] }
    var out: [String: Any] = [:]
    for (k, v) in info {
        let key = String(describing: k)
        if v is String || v is Int || v is Double || v is Bool || v is NSNumber {
            out[key] = v
        } else {
            out[key] = String(describing: v)
        }
    }
    return out
}

let observer = DistributedNotificationCenter.default().addObserver(
    forName: NSNotification.Name("com.apple.Music.playerInfo"),
    object: nil,
    queue: OperationQueue.main
) { notification in
    emitJSON([
        "event": "playerInfo",
        "data": sanitizeUserInfo(notification.userInfo)
    ])
}

// MARK: - Stdin Reader Thread (Exits Cleanly on EOF)

let stdinThread = Thread {
    while let line = readLine(strippingNewline: true) {
        if line.isEmpty { continue }
        handleRequest(line)
    }
    // Parent closed stdin or exited — drain pending requests & stdout before terminating
    DispatchQueue.main.async {
        outputQueue.sync {}
        exit(0)
    }
}
stdinThread.name = "com.cadence.bridge.stdin"
stdinThread.start()

// Signal readiness to parent Node process
emitJSON(["event": "ready", "pid": ProcessInfo.processInfo.processIdentifier])

// Keep main RunLoop alive to service DistributedNotificationCenter + OSAKit calls
_ = observer
RunLoop.main.run()
