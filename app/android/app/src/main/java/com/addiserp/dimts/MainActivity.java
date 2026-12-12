package com.addiserp.dimts;

import android.media.AudioManager;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CallAudioPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Test build: keep the screen on while the app is open so calls are not cut by the phone sleeping.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // Volume buttons control call volume
        setVolumeControlStream(AudioManager.STREAM_VOICE_CALL);
    }
}
