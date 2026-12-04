package expo.modules.finkart;

import android.content.*;
import android.database.Cursor;
import android.database.sqlite.*;
import org.json.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import androidx.work.*;
import java.util.concurrent.TimeUnit;

final class Outbox extends SQLiteOpenHelper {
  private static Outbox instance;
  static synchronized Outbox get(Context c) { if(instance==null) instance=new Outbox(c.getApplicationContext()); return instance; }
  private Outbox(Context c) { super(c,"finkart_outbox.db",null,1); }
  @Override public void onCreate(SQLiteDatabase db) {
    db.execSQL("CREATE TABLE entries (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending', error TEXT, created_at INTEGER NOT NULL)");
    db.execSQL("CREATE INDEX entries_user ON entries(user_id,created_at)");
  }
  @Override public void onUpgrade(SQLiteDatabase db,int old,int next) { throw new IllegalStateException("Unsupported outbox version"); }
  static String path(String kind) {
    switch(kind) {case "income": return "/income-entries"; case "expense":return "/expenses";case "borrow":return "/borrows";case "lend":return "/lends";default:throw new IllegalArgumentException("Invalid entry type");}
  }
  synchronized String enqueue(Context c,String user,String kind,String json) throws Exception {
    JSONObject session=SessionStore.get(c);
    if(session==null || !user.equals(session.getString("userId"))) throw new IllegalStateException("Sign in to this account first");
    path(kind); JSONObject payload=new JSONObject(json);
    if(!payload.getString("amount").matches("[0-9]+(\\.[0-9]{1,2})?")) throw new IllegalArgumentException("Enter a valid amount with up to two decimals");
    BigDecimal amount=new BigDecimal(payload.getString("amount"));
    if(amount.signum()<=0 || amount.scale()>2 || amount.compareTo(new BigDecimal("9999999999.99"))>0) throw new IllegalArgumentException("Enter a valid positive amount (up to 2 decimals)");
    String label=kind.equals("income")||kind.equals("expense")?"title":"personName";
    if(payload.optString(label).trim().isEmpty() || payload.optString(label).length()>200) throw new IllegalArgumentException("Title or person is required (max 200 characters)");
    LocalDate.parse(payload.getString("date"));
    String id=payload.optString("clientEntryId",UUID.randomUUID().toString()); UUID.fromString(id);
    payload.put("clientEntryId",id);
    SQLiteDatabase db=getWritableDatabase();
    try(Cursor existing=db.rawQuery("SELECT user_id,payload FROM entries WHERE id=?",new String[]{id})) {
      if(existing.moveToFirst()) {
        if(!user.equals(existing.getString(0)) || !payload.toString().equals(existing.getString(1))) throw new IllegalStateException("Entry identifier already used");
        return id;
      }
    }
    ContentValues values=new ContentValues(); values.put("id",id);values.put("user_id",user);values.put("kind",kind);values.put("payload",payload.toString());values.put("created_at",System.currentTimeMillis());
    db.insertOrThrow("entries",null,values); schedule(c); return id;
  }
  static volatile boolean syncing = false;
  synchronized String mutation(Context c,String user,String kind,String method,String target,String json) throws Exception {
    JSONObject session=SessionStore.get(c);
    if(session==null || !user.equals(session.getString("userId"))) throw new IllegalStateException("Sign in to this account first");
    path(kind);
    if(!method.equals("put") && !method.equals("delete"))throw new IllegalArgumentException("Invalid method");
    UUID.fromString(target.replace("pending:",""));
    JSONObject payload=new JSONObject(json); String id=UUID.randomUUID().toString();
    if(target.startsWith("pending:") && !syncing) {
      String createId=target.substring(8);
      try(Cursor cursor=getReadableDatabase().rawQuery("SELECT payload FROM entries WHERE id=? AND user_id=? AND state='pending'",new String[]{createId,user})) {
        if(cursor.moveToFirst()) {
          if(method.equals("delete")){getWritableDatabase().delete("entries","id=? AND user_id=?",new String[]{createId,user});return createId;}
          JSONObject create=new JSONObject(cursor.getString(0));java.util.Iterator<String> keys=payload.keys();while(keys.hasNext()){String key=keys.next();if(!key.startsWith("__") && !key.equals("baseRevision") && !key.equals("operationId"))create.put(key,payload.get(key));}
          ContentValues v=new ContentValues();v.put("payload",create.toString());getWritableDatabase().update("entries",v,"id=? AND user_id=?",new String[]{createId,user});schedule(c);return createId;
        }
      }
    }
    try(Cursor prior=getReadableDatabase().rawQuery("SELECT id,payload FROM entries WHERE user_id=? AND kind=? AND state<>'synced' ORDER BY created_at DESC,rowid DESC",new String[]{user,kind})) {
      while(prior.moveToNext()){if(target.equals(new JSONObject(prior.getString(1)).optString("__target"))){payload.put("__after",prior.getString(0));break;}}
    }
    payload.put("__method",method).put("__target",target).put("operationId",id);
    ContentValues values=new ContentValues();values.put("id",id);values.put("user_id",user);values.put("kind",kind);values.put("payload",payload.toString());values.put("created_at",System.currentTimeMillis());
    getWritableDatabase().insertOrThrow("entries",null,values);schedule(c);return id;
  }
  synchronized void result(String id,JSONObject response) throws Exception {
    try(Cursor cursor=getReadableDatabase().rawQuery("SELECT payload FROM entries WHERE id=?",new String[]{id})) {
      if(cursor.moveToFirst()) {JSONObject payload=new JSONObject(cursor.getString(0));payload.put("__result",response);ContentValues v=new ContentValues();v.put("payload",payload.toString());getWritableDatabase().update("entries",v,"id=?",new String[]{id});}
    }
  }
  synchronized JSONObject dependency(String user,String target) throws Exception {
    try(Cursor cursor=getReadableDatabase().rawQuery("SELECT payload,state FROM entries WHERE user_id=? AND id=?",new String[]{user,target.replace("pending:","")})) {
      if(cursor.moveToFirst() && cursor.getString(1).equals("synced"))return new JSONObject(cursor.getString(0)).getJSONObject("__result");
    } return null;
  }
  synchronized void resolve(String user,String id,boolean keep, String revision) throws Exception {
    if(!keep){
      JSONObject cloud=null;
      try(Cursor item=getReadableDatabase().rawQuery("SELECT payload FROM entries WHERE user_id=? AND id=?",new String[]{user,id})){if(item.moveToFirst())cloud=new JSONObject(item.getString(0)).optJSONObject("__result");}
      JSONObject record=cloud==null?null:cloud.optJSONObject("current");
      try(Cursor children=getReadableDatabase().rawQuery("SELECT id,payload FROM entries WHERE user_id=?",new String[]{user})){
        while(children.moveToNext()){JSONObject child=new JSONObject(children.getString(1));if(!id.equals(child.optString("__after")))continue;child.remove("__after");if(record!=null)child.put("baseRevision",record.getLong("revision"));ContentValues v=new ContentValues();v.put("payload",child.toString());v.put("state",record==null?"failed":"pending");getWritableDatabase().update("entries",v,"id=? AND user_id=?",new String[]{children.getString(0),user});}
      }
      getWritableDatabase().delete("entries","user_id=? AND id=? AND state IN ('failed','conflict')",new String[]{user,id});return;}
    try(Cursor cursor=getReadableDatabase().rawQuery("SELECT payload FROM entries WHERE user_id=? AND id=? AND state='conflict'",new String[]{user,id})) {
      if(cursor.moveToFirst()){JSONObject p=new JSONObject(cursor.getString(0));p.remove("__after");p.put("baseRevision",Long.parseLong(revision));p.put("operationId",UUID.randomUUID().toString());ContentValues v=new ContentValues();v.put("payload",p.toString());v.put("state","pending");v.putNull("error");getWritableDatabase().update("entries",v,"id=? AND user_id=?",new String[]{id,user});}
    }
  }
  synchronized JSONArray list(String user,boolean pendingOnly) throws JSONException {
    JSONArray result=new JSONArray();
    try(Cursor cursor=getReadableDatabase().rawQuery("SELECT id,kind,payload,state,error,created_at FROM entries WHERE user_id=?"+(pendingOnly?" AND state='pending'":"")+" ORDER BY created_at,rowid",new String[]{user})) {
      while(cursor.moveToNext()) result.put(new JSONObject().put("id",cursor.getString(0)).put("kind",cursor.getString(1)).put("payload",new JSONObject(cursor.getString(2))).put("state",cursor.getString(3)).put("error",cursor.isNull(4)?JSONObject.NULL:cursor.getString(4)).put("createdAt",cursor.getLong(5)));
    } return result;
  }
  synchronized void state(String id,String state,String error) { ContentValues v=new ContentValues();v.put("state",state);v.put("error",error);getWritableDatabase().update("entries",v,"id=?",new String[]{id}); }
  synchronized void retry(String user) { ContentValues v=new ContentValues();v.put("state","pending");v.putNull("error");getWritableDatabase().update("entries",v,"user_id=? AND state='failed'",new String[]{user}); }
  synchronized void discard(String user,String id) { getWritableDatabase().delete("entries","user_id=? AND id=? AND state='failed'",new String[]{user,id}); }
  synchronized void clearUser(String user) {getWritableDatabase().delete("entries","user_id=?",new String[]{user});}
  static void schedule(Context c) {
    Constraints constraints=new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    OneTimeWorkRequest request=new OneTimeWorkRequest.Builder(SyncWorker.class).setConstraints(constraints).setBackoffCriteria(BackoffPolicy.EXPONENTIAL,30,TimeUnit.SECONDS).build();
    WorkManager.getInstance(c).enqueueUniqueWork("finkart-sync",ExistingWorkPolicy.APPEND_OR_REPLACE,request);
  }
}
