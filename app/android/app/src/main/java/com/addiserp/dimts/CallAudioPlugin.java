package com.addiserp.dimts;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Puts the phone in call mode during a Dimts call and routes audio to the loudspeaker or the earpiece. */
@CapacitorPlugin(name = "CallAudio")
public class CallAudioPlugin extends Plugin {

    private AudioManager am() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    @PluginMethod
    public void start(PluginCall call) {
        AudioManager am = am();
        am.setMode(AudioManager.MODE_IN_COMMUNICATION);
        am.setMicrophoneMute(false);
        boolean ok = route(am, Boolean.TRUE.equals(call.getBoolean("speaker", true)));
        JSObject r = new JSObject();
        r.put("routed", ok);
        r.put("volume", am.getStreamVolume(AudioManager.STREAM_VOICE_CALL));
        r.put("maxVolume", am.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL));
        call.resolve(r);
    }

    @PluginMethod
    public void setSpeaker(PluginCall call) {
        JSObject r = new JSObject();
        r.put("routed", route(am(), Boolean.TRUE.equals(call.getBoolean("on", true))));
        call.resolve(r);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        AudioManager am = am();
        if (Build.VERSION.SDK_INT >= 31) am.clearCommunicationDevice();
        else am.setSpeakerphoneOn(false);
        am.setMode(AudioManager.MODE_NORMAL);
        call.resolve();
    }

    private boolean route(AudioManager am, boolean speaker) {
        if (Build.VERSION.SDK_INT >= 31) {
            int want = speaker ? AudioDeviceInfo.TYPE_BUILTIN_SPEAKER : AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
            for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                if (d.getType() == want) return am.setCommunicationDevice(d);
            }
            return false;
        }
        am.setSpeakerphoneOn(speaker);
        return true;
    }
}
