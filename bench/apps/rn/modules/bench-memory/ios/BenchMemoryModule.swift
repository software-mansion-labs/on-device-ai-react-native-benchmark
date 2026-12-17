import ExpoModulesCore
import Darwin

/// Reports the same number Xcode's memory gauge and Instruments show: `phys_footprint`
/// from `task_info(TASK_VM_INFO)`. This is the metric work item A3 asks for on iOS.
public class BenchMemoryModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BenchMemory")

    Function("getMemoryInfo") { () -> [String: Any] in
      var info = task_vm_info_data_t()
      var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
      let kr = withUnsafeMutablePointer(to: &info) { ptr -> kern_return_t in
        ptr.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { intPtr in
          task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), intPtr, &count)
        }
      }
      guard kr == KERN_SUCCESS else {
        throw BenchMemoryException(kr)
      }
      return [
        "footprintBytes": Double(info.phys_footprint),
        "secondaryBytes": Double(info.resident_size),
        "metric": "phys_footprint",
        "lowMemory": false,
      ]
    }

    // C7 thermal gate: ProcessInfo.thermalState, recorded by the app at plan start/end.
    Function("getThermalState") { () -> [String: Any] in
      let s = ProcessInfo.processInfo.thermalState
      let name: String
      switch s {
      case .nominal: name = "nominal"
      case .fair: name = "fair"
      case .serious: name = "serious"
      case .critical: name = "critical"
      @unknown default: name = "unknown"
      }
      return ["state": name, "level": s.rawValue]
    }
  }
}

final class BenchMemoryException: GenericException<kern_return_t> {
  override var reason: String {
    "task_info(TASK_VM_INFO) failed with kern_return_t \(param)"
  }
}
