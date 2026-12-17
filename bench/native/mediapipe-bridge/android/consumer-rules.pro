# B13: MediaPipe Tasks 1.2.2 AARs ship no consumer ProGuard rules. Their JNI calls back into Java by name and they use
# protobuf-lite reflection and Flogger's backend lookup by class name, so R8 must keep them. In variant `native` the same
# classes are already kept by expo-ai-kit's consumer rules and the app's B7 rules; these rules keep the bridge working
# in a release build without expo-ai-kit (e.g. BENCH_EXCLUDE=expo-ai-kit).
-keep class com.google.mediapipe.** { *; }
-keep class * extends com.google.protobuf.GeneratedMessageLite { *; }
-keep class com.google.common.flogger.** { *; }
-dontwarn com.google.mediapipe.**
