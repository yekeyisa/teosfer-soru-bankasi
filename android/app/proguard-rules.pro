# Hata ayıklama ve satır numaralarını koruma
-keepattributes SourceFile,LineNumberTable
-keepattributes *Annotation*
-keepattributes JavascriptInterface

# Capacitor çekirdek sınıflarını ve eklenti köprüsünü koru
-keep public class com.getcapacitor.** { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Web/WebView arayüzlerini koru
-keepclassmembers class * extends android.webkit.WebViewClient {
    public void *(..);
}
-keepclassmembers class * extends android.webkit.WebChromeClient {
    public void *(..);
}

# Google Play Integrity & Play Services koruması
-keep class com.google.android.play.core.** { *; }
-keep class com.google.android.gms.** { *; }

# Cordova uyumluluk eklentileri
-keep class org.apache.cordova.** { *; }