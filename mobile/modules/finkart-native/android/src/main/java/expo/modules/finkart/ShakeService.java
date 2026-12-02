package expo.modules.finkart;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.hardware.*;
import android.os.*;
import android.provider.Settings;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;
import java.time.LocalDate;
import java.time.ZoneId;

public class ShakeService extends Service implements SensorEventListener {
  private SensorManager sensors; private WindowManager windows; private View popup;
  private final ShakeDetector detector = new ShakeDetector();
  private final Handler main=new Handler(Looper.getMainLooper());
  private final Runnable permissionCheck=new Runnable(){public void run(){if(!allowed()){getSharedPreferences("shake",0).edit().putBoolean("enabled",false).apply();closePopup();stopSelf();return;}main.postDelayed(this,3000);}};
  private final BroadcastReceiver screen=new BroadcastReceiver(){@Override public void onReceive(Context c,Intent i){if(Intent.ACTION_SCREEN_OFF.equals(i.getAction())){sensors.unregisterListener(ShakeService.this);detector.reset();closePopup();}else listen();}};
  private boolean allowed(){return ((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled() && Settings.canDrawOverlays(this) && SessionStore.get(this)!=null && !SessionStore.expired(this);}
  private boolean unlocked(){return ((PowerManager)getSystemService(POWER_SERVICE)).isInteractive() && !((KeyguardManager)getSystemService(KEYGUARD_SERVICE)).isKeyguardLocked();}
  private void listen(){if(allowed() && unlocked())sensors.registerListener(this,sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER),SensorManager.SENSOR_DELAY_GAME);}
  @Override public void onCreate(){super.onCreate();sensors=(SensorManager)getSystemService(SENSOR_SERVICE);windows=(WindowManager)getSystemService(WINDOW_SERVICE);
    IntentFilter filter=new IntentFilter();filter.addAction(Intent.ACTION_SCREEN_OFF);filter.addAction(Intent.ACTION_SCREEN_ON);filter.addAction(Intent.ACTION_USER_PRESENT);
    if(Build.VERSION.SDK_INT>=33)registerReceiver(screen,filter,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(screen,filter);
  }
  @Override public int onStartCommand(Intent intent,int flags,int startId){
    if(intent!=null && "pause".equals(intent.getAction())) {getSharedPreferences("shake",0).edit().putBoolean("enabled",false).apply();stopSelf();return START_NOT_STICKY;}
    if(!allowed()){stopSelf();return START_NOT_STICKY;}
    NotificationManager manager=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
    manager.createNotificationChannel(new NotificationChannel("shake","Shake Quick Add",NotificationManager.IMPORTANCE_LOW));
    PendingIntent pause=PendingIntent.getService(this,20,new Intent(this,ShakeService.class).setAction("pause"),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    Intent launch=getPackageManager().getLaunchIntentForPackage(getPackageName());
    Notification notification=new NotificationCompat.Builder(this,"shake").setSmallIcon(android.R.drawable.ic_menu_edit).setContentTitle("FinKart · Shake Quick Add")
      .setContentText("Shake while unlocked to add an entry").setOngoing(true).setSilent(true)
      .setContentIntent(PendingIntent.getActivity(this,21,launch,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE)).addAction(0,"Pause",pause).build();
    if(Build.VERSION.SDK_INT>=34)startForeground(47,notification,ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);else startForeground(47,notification);
    listen();main.removeCallbacks(permissionCheck);main.post(permissionCheck);return START_NOT_STICKY;
  }
  @Override public void onSensorChanged(SensorEvent event){
    if(!unlocked() || popup!=null)return;
    double g=Math.sqrt(event.values[0]*event.values[0]+event.values[1]*event.values[1]+event.values[2]*event.values[2])/SensorManager.GRAVITY_EARTH;
    if (detector.sample(g, SystemClock.elapsedRealtime())) showPopup();
  }
  @Override public void onAccuracyChanged(Sensor s,int accuracy){}
  private int dp(int value){return (int)(value*getResources().getDisplayMetrics().density);}
  private TextView text(String value,int size){TextView view=new TextView(this);view.setText(value);view.setTextSize(size);view.setTextColor(Color.rgb(17,37,66));view.setPadding(0,dp(7),0,dp(7));return view;}
  private EditText field(String hint,int input){EditText view=new EditText(this);view.setHint(hint);view.setTextColor(Color.BLACK);view.setHintTextColor(Color.DKGRAY);view.setInputType(input);view.setSingleLine(true);return view;}
  private void showPopup(){
    if(popup!=null || !allowed() || !unlocked())return;
    JSONObject session=SessionStore.get(this); final String user=session.optString("userId");
    LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(22),dp(18),dp(22),dp(18));
    GradientDrawable bg=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{Color.rgb(248,252,255),Color.rgb(218,235,255)});bg.setStroke(dp(1),Color.rgb(157,194,231));bg.setCornerRadius(dp(24));box.setBackground(bg);box.setElevation(dp(20));
    box.addView(text("FinKart · Quick add",22));box.addView(text("Saved on this phone, then synced to your account.",12));
    Spinner kind=new Spinner(this);String[] names={"Expense","Borrow","Lend"};kind.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,names));box.addView(kind);
    EditText title=field("Title or person",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);box.addView(title);
    EditText amount=field("Amount in ₹",InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_FLAG_DECIMAL);box.addView(amount);
    EditText date=field("YYYY-MM-DD",InputType.TYPE_CLASS_DATETIME|InputType.TYPE_DATETIME_VARIATION_DATE);date.setText(LocalDate.now(ZoneId.of("Asia/Kolkata")).toString());box.addView(date);
    TextView error=text("",12);error.setTextColor(Color.rgb(180,40,40));box.addView(error);
    LinearLayout buttons=new LinearLayout(this);Button cancel=new Button(this);cancel.setText("Cancel");cancel.setOnClickListener(v->closePopup());buttons.addView(cancel,new LinearLayout.LayoutParams(0,-2,1));
    Button save=new Button(this);save.setText("Save");buttons.addView(save,new LinearLayout.LayoutParams(0,-2,1));box.addView(buttons);
    save.setOnClickListener(v->{try{String selected=names[kind.getSelectedItemPosition()].toLowerCase(java.util.Locale.ROOT);
      JSONObject payload=new JSONObject().put("amount",amount.getText().toString().trim()).put("date",date.getText().toString().trim()).put(selected.equals("borrow")||selected.equals("lend")?"personName":"title",title.getText().toString().trim());
      Outbox.get(this).enqueue(this,user,selected,payload.toString());closePopup();Toast.makeText(this,"Saved · upload queued",Toast.LENGTH_SHORT).show();
    }catch(Exception ex){error.setText(ex.getMessage()==null?"Check your entry and try again":ex.getMessage());}});
    ScrollView scroll=new ScrollView(this);scroll.addView(box);
    WindowManager.LayoutParams params=new WindowManager.LayoutParams(Math.min(getResources().getDisplayMetrics().widthPixels-dp(32),dp(440)),WindowManager.LayoutParams.WRAP_CONTENT,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_DIM_BEHIND,PixelFormat.TRANSLUCENT);
    params.gravity=Gravity.CENTER;params.dimAmount=.35f;params.softInputMode=WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
    try{windows.addView(scroll,params);popup=scroll;}catch(RuntimeException ex){popup=null;stopSelf();}
  }
  private void closePopup(){if(popup!=null){try{windows.removeView(popup);}catch(RuntimeException ignored){}popup=null;detector.cooldown(SystemClock.elapsedRealtime());}}
  @Override public void onDestroy(){main.removeCallbacksAndMessages(null);sensors.unregisterListener(this);try{unregisterReceiver(screen);}catch(Exception ignored){}closePopup();super.onDestroy();}
  @Override public IBinder onBind(Intent intent){return null;}
}
