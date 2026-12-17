Pod::Spec.new do |s|
  s.name           = 'BenchMemory'
  s.version        = '0.1.0'
  s.summary        = 'Process memory footprint (phys_footprint) for the benchmark harness'
  s.description    = s.summary
  s.author         = 'bench'
  s.homepage       = 'https://github.com/software-mansion/react-native-executorch'
  s.license        = 'MIT'
  s.platforms      = { :ios => '17.0' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
