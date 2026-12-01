package expo.modules.finkart;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class SessionStore {
  private static final String ALIAS = "finkart_session_v1";
  private static SecretKey key() throws Exception {
    KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null);
    if (!store.containsAlias(ALIAS)) {
      KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
      gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
      gen.generateKey();
    }
    return (SecretKey) store.getKey(ALIAS, null);
  }
  static synchronized void set(Context c, String json) throws Exception {
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key());
    String sealed = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(cipher.doFinal(json.getBytes(java.nio.charset.StandardCharsets.UTF_8)), Base64.NO_WRAP);
    if (!c.getSharedPreferences("secure_session",0).edit().putString("session", sealed).putBoolean("expired", false).commit()) throw new Exception("Unable to save session");
  }
  static synchronized JSONObject get(Context c) {
    try {
      String sealed = c.getSharedPreferences("secure_session",0).getString("session", null);
      if (sealed == null) return null;
      String[] parts = sealed.split(":");
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
      return new JSONObject(new String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)), java.nio.charset.StandardCharsets.UTF_8));
    } catch (Exception ignored) { return null; }
  }
  static synchronized void clear(Context c) { c.getSharedPreferences("secure_session",0).edit().clear().commit(); }
  static boolean expired(Context c) { return c.getSharedPreferences("secure_session",0).getBoolean("expired",false); }
  static void expire(Context c) { c.getSharedPreferences("secure_session",0).edit().putBoolean("expired",true).commit(); c.stopService(new android.content.Intent(c,ShakeService.class)); }
}
