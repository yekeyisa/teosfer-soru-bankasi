package com.teosfer.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.integrity.IntegrityManagerFactory;
import com.google.android.play.core.integrity.StandardIntegrityManager;

@CapacitorPlugin(name = "PlayIntegrity")
public class PlayIntegrityPlugin extends Plugin {

    private static final long CLOUD_PROJECT_NUMBER = 42126321586L;

    private StandardIntegrityManager integrityManager;
    private StandardIntegrityManager.StandardIntegrityTokenProvider tokenProvider;

    @Override
    public void load() {
        integrityManager =
            IntegrityManagerFactory.createStandard(getContext());
    }

    @PluginMethod
    public void prepare(PluginCall call) {
        if (integrityManager == null) {
            call.reject("Play Integrity manager hazır değil.");
            return;
        }

        integrityManager
            .prepareIntegrityToken(
                StandardIntegrityManager.PrepareIntegrityTokenRequest
                    .builder()
                    .setCloudProjectNumber(CLOUD_PROJECT_NUMBER)
                    .build()
            )
            .addOnSuccessListener(provider -> {
                tokenProvider = provider;

                JSObject result = new JSObject();
                result.put("ready", true);
                call.resolve(result);
            })
            .addOnFailureListener(exception ->
                call.reject(
                    "Play Integrity hazırlığı başarısız.",
                    exception
                )
            );
    }

    @PluginMethod
    public void requestToken(PluginCall call) {
        String requestHash = call.getString("requestHash");

        if (requestHash == null || requestHash.trim().isEmpty()) {
            call.reject("requestHash gerekli.");
            return;
        }

        if (tokenProvider == null) {
            call.reject("Play Integrity henüz hazırlanmadı.");
            return;
        }

        tokenProvider
            .request(
                StandardIntegrityManager.StandardIntegrityTokenRequest
                    .builder()
                    .setRequestHash(requestHash)
                    .build()
            )
            .addOnSuccessListener(response -> {
                JSObject result = new JSObject();
                result.put("token", response.token());
                call.resolve(result);
            })
            .addOnFailureListener(exception ->
                call.reject(
                    "Play Integrity token isteği başarısız.",
                    exception
                )
            );
    }
}
