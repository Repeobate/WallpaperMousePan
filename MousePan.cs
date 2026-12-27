using System;
using System.IO;
using System.Drawing;
using System.Text;
using System.Windows.Forms;
using System.Diagnostics;
using System.Threading;
using System.Linq;
using System.Runtime.InteropServices;

class MousePan : ApplicationContext {
 const string title="壁纸随鼠标浏览";
 static string root { get { return File.ReadAllText(PathOf("workshop.txt")).Trim(); } }
 static string home=AppDomain.CurrentDomain.BaseDirectory;
 static string startup=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup),"WallpaperMousePan.lnk");
 static string PathOf(string f){return Path.Combine(home,f);}
 static string log=PathOf("运行记录.txt");
 static object logLock=new object();
 static void Note(string s){if(String.IsNullOrEmpty(s))return;try{lock(logLock){File.AppendAllText(log,s+Environment.NewLine,new UTF8Encoding(true));}}catch{}}
 static void Mark(string f,bool value){if(value)File.WriteAllText(PathOf(f),"1");else if(File.Exists(PathOf(f)))File.Delete(PathOf(f));}
 static bool Has(string f){return File.Exists(PathOf(f));}
 static void Startup(bool enabled){
  if(enabled){
   dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
   dynamic link=shell.CreateShortcut(startup);
   link.TargetPath=Application.ExecutablePath;link.WorkingDirectory=home;link.Arguments="/tray";
   link.Description=title;link.Save();
  }else if(File.Exists(startup)){
   dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
   dynamic link=shell.CreateShortcut(startup);
   if(String.Equals(link.TargetPath,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase))File.Delete(startup);
  }
 }
 readonly NotifyIcon icon=new NotifyIcon();
 readonly System.Windows.Forms.Timer timer=new System.Windows.Forms.Timer();
 readonly Form panel=new Form();
 readonly Label status=new Label(),detail=new Label();
 readonly Button toggle=new Button(),scan=new Button();
 readonly CheckBox login=new CheckBox();
 readonly ToolStripMenuItem pauseMenu=new ToolStripMenuItem();
 FileSystemWatcher watcher;
 Process worker;
 DateTime next=DateTime.Now.AddSeconds(1);
 long change,first;
 bool quitting,restore,force;
 string current="",last="等待首次检查";
 static Mutex single;
 [STAThread] static void Main(string[] args){
  Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
  string arg=args.Length>0?args[0]:"/show";
  try{
   bool created;single=new Mutex(true,@"Local\WallpaperMousePan_v3",out created);
   if(arg=="/enable"){Startup(true);Mark("paused",false);}
   if(!created){if(arg!="/tray"&&arg!="/enable")Mark(arg=="/scan"?"request-scan":arg=="/restore"?"request-restore":"request-show",true);return;}
   if(arg=="/scan")Mark("request-scan",true);if(arg=="/restore")Mark("request-restore",true);
   Application.Run(new MousePan(arg=="/show"));single.ReleaseMutex();
  }catch(Exception e){Note(e.ToString());if(arg!="/tray"&&arg!="/enable")MessageBox.Show(e.Message,title);}
 }
 void Watch(){
  if(watcher!=null||!Directory.Exists(root))return;
  watcher=new FileSystemWatcher(root);
  watcher.IncludeSubdirectories=true;watcher.InternalBufferSize=32768;
  watcher.NotifyFilter=NotifyFilters.FileName|NotifyFilters.DirectoryName|NotifyFilters.LastWrite|NotifyFilters.Size;
  watcher.Created+=Changed;watcher.Deleted+=Changed;watcher.Changed+=Changed;watcher.Renamed+=Changed;
  watcher.Error+=delegate{Dirty();};
  watcher.EnableRaisingEvents=true;
 }
 void Dirty(){long ticks=DateTime.UtcNow.Ticks;Interlocked.CompareExchange(ref first,ticks,0);Interlocked.Exchange(ref change,ticks);}
 void Changed(object sender,FileSystemEventArgs e){
  string ext=Path.GetExtension(e.Name).ToLowerInvariant();
  if(ext==""||new[]{".js",".json",".pkg",".html",".htm",".mp4",".webm",".m4v",".mkv",".mov",".avi",".wmv",".flv"}.Contains(ext))Dirty();
 }
 void Pause(){
  if(restore||quitting)return;
  Mark("paused",!Has("paused"));if(!Has("paused"))next=DateTime.Now;
  RefreshState();
 }
 void Scan(){if(restore||quitting)return;Mark("paused",false);force=true;next=DateTime.Now;RefreshState();}
 void AskRestore(){
  ShowPanel();
  if(restore||quitting||MessageBox.Show(panel,"暂停后续自动处理，并从备份还原已应用的壁纸？\n如果有正在转换的视频，会先等它完成。",title,MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
  Mark("paused",true);restore=true;force=false;RefreshState();
 }
 void OpenLog(){Process.Start(new ProcessStartInfo("notepad.exe","\""+log+"\""){UseShellExecute=false});}
 void ShowPanel(){panel.Show();panel.WindowState=FormWindowState.Normal;panel.Activate();RefreshState();}
 void RequestExit(bool remove){
  if(remove){
   if(MessageBox.Show("移除登录启动项并退出自动工具？\n现有壁纸效果与备份会保留。如需恢复原壁纸，请先使用还原功能。",title,MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
   Startup(false);Mark("paused",true);
  }
  quitting=true;Mark("stop",true);RefreshState();
 }
 void RefreshState(){
  bool paused=Has("paused");
  string s=quitting?"即将退出":restore?"等待还原":worker!=null?(current=="restore"?"正在还原":paused?"正在完成当前项目":"正在检查壁纸"):paused?"已暂停":watcher==null?"等待壁纸库连接":Interlocked.Read(ref change)!=0?"等待下载完成":"自动监测中";
  status.Text=s;detail.Text=last;toggle.Text=pauseMenu.Text=paused?"继续自动处理":"暂停自动处理";
  scan.Enabled=toggle.Enabled=!restore&&!quitting;
  icon.Text=title+" · "+s;
  login.Checked=File.Exists(startup);
 }
 void RunWorker(string mode){
  if(File.Exists(log)&&new FileInfo(log).Length>2000000){File.Copy(log,PathOf("上次运行记录.txt"),true);File.WriteAllText(log,"",new UTF8Encoding(true));}
  current=mode;
  var p=new Process();
  p.StartInfo=new ProcessStartInfo(PathOf("node.exe"),"manage.cjs "+mode){WorkingDirectory=home,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8};
  p.StartInfo.EnvironmentVariables.Remove("NODE_OPTIONS");
  p.OutputDataReceived+=delegate(object sender,DataReceivedEventArgs a){Note(a.Data);};
  p.ErrorDataReceived+=delegate(object sender,DataReceivedEventArgs a){Note(a.Data);};
  p.Start();worker=p;p.BeginOutputReadLine();p.BeginErrorReadLine();
  try{p.PriorityClass=ProcessPriorityClass.BelowNormal;}catch{}
  next=DateTime.Now.AddMinutes(5);
 }
 void Tick(){
  if(Has("request-show")){Mark("request-show",false);ShowPanel();}
  if(Has("request-scan")){Mark("request-scan",false);Scan();ShowPanel();}
  if(Has("request-restore")){Mark("request-restore",false);AskRestore();}
  if(worker!=null&&worker.HasExited){
   worker.WaitForExit();int code=worker.ExitCode;worker.Dispose();worker=null;
   last=DateTime.Now.ToString("HH:mm:ss")+"   "+(current=="restore"?(code==0?"已还原，自动处理已暂停":"部分文件未还原，请查看记录"):code==0?"检查完成":code==2?"下载尚未完成，稍后重试":"部分项目待重试，请查看记录");
   if(code==2)next=DateTime.Now.AddSeconds(25);
  }
  if(quitting&&worker==null){icon.Visible=false;icon.Dispose();timer.Stop();if(watcher!=null)watcher.Dispose();ExitThread();return;}
  if(watcher!=null&&!Directory.Exists(root)){watcher.Dispose();watcher=null;}
  if(watcher==null&&Directory.Exists(root)){Watch();next=DateTime.Now;}
  if(worker==null&&!quitting){
   if(restore){restore=false;RunWorker("restore");}
   else if(!Has("paused")&&watcher!=null){
    long t=DateTime.UtcNow.Ticks,c=Interlocked.Read(ref change),a=Interlocked.Read(ref first);
    if(force||DateTime.Now>=next||(c!=0&&(t-c>80000000||t-a>600000000))){
     Interlocked.Exchange(ref change,0);Interlocked.Exchange(ref first,0);
     RunWorker(force?"scan":"watch");force=false;
    }
   }
  }
  RefreshState();
 }
 void Btn(Button b,string label,int x,int y,int width,Action action){
  b.Text=label;b.SetBounds(x,y,width,36);b.UseVisualStyleBackColor=true;b.Click+=delegate{action();};panel.Controls.Add(b);
 }
 MousePan(bool show){
  Mark("stop",false);Note(DateTime.Now.ToString("s")+"  自动工具启动");
  panel.Text=title;panel.Font=new Font("Microsoft YaHei UI",10);panel.AutoScaleMode=AutoScaleMode.None;
  panel.ClientSize=new Size(468,310);panel.StartPosition=FormStartPosition.CenterScreen;panel.FormBorderStyle=FormBorderStyle.FixedDialog;panel.MaximizeBox=false;
  panel.FormClosing+=delegate(object sender,FormClosingEventArgs e){if(e.CloseReason==CloseReason.UserClosing){panel.Hide();e.Cancel=true;}};
  panel.Icon=SystemIcons.Application;
  status.Font=new Font(panel.Font.FontFamily,16,FontStyle.Bold);status.ForeColor=Color.FromArgb(24,86,110);
  status.SetBounds(22,16,430,39);detail.SetBounds(24,60,425,28);panel.Controls.Add(status);panel.Controls.Add(detail);
  var line=new Label{Text="Steam 创意工坊   ·   Wallpaper Engine",ForeColor=Color.DimGray};line.SetBounds(24,92,430,25);panel.Controls.Add(line);
  login.SetBounds(24,122,410,26);login.Text="登录 Windows 时启动";login.Click+=delegate{Startup(login.Checked);};panel.Controls.Add(login);
  Btn(toggle,"暂停自动处理",24,165,144,Pause);Btn(scan,"立即重新扫描",176,165,139,Scan);Btn(new Button(),"查看记录",323,165,121,OpenLog);
  Btn(new Button(),"还原壁纸并暂停",24,212,196,AskRestore);Btn(new Button(),"移除开机自启并退出",228,212,216,delegate{RequestExit(true);});
  var tip=new Label{Text="关闭窗口后仍在托盘运行。暂停时会完成当前项目。",ForeColor=Color.DimGray};tip.SetBounds(24,264,435,28);panel.Controls.Add(tip);
  var menu=new ContextMenuStrip();menu.Items.Add("打开控制面板",null,delegate{ShowPanel();});pauseMenu.Click+=delegate{Pause();};menu.Items.Add(pauseMenu);
  menu.Items.Add("查看记录",null,delegate{OpenLog();});menu.Items.Add("本次退出",null,delegate{RequestExit(false);});
  icon.Icon=SystemIcons.Application;icon.ContextMenuStrip=menu;icon.DoubleClick+=delegate{ShowPanel();};icon.Visible=true;
  timer.Interval=1000;timer.Tick+=delegate{try{Tick();}catch(Exception e){Note(e.Message);last="检查遇到问题，请查看记录";next=DateTime.Now.AddMinutes(5);}};timer.Start();
  RefreshState();if(show)ShowPanel();
 }
}
