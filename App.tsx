
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { User, Job, Enrollment, WithdrawalRequest, CMSPage, UserRole, JobStatus, WithdrawalStatus } from './types';
import { db } from './db';
import { Icons, APP_NAME } from './constants';
import { generateJobDescription } from './services/geminiService';

const FORMSPREE_URL = "https://formspree.io/f/xlgnopoa";

// --- Shared Components ---

const Button: React.FC<{
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'success';
  className?: string;
  disabled?: boolean;
}> = ({ children, onClick, type = 'button', variant = 'primary', className = '', disabled = false }) => {
  const base = "px-4 py-2 rounded-lg font-medium transition-all active:scale-95 disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-2";
  const variants = {
    primary: "bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm",
    secondary: "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50",
    danger: "bg-rose-500 text-white hover:bg-rose-600",
    success: "bg-emerald-600 text-white hover:bg-emerald-700",
    ghost: "text-slate-600 hover:bg-slate-100"
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${variants[variant]} ${className}`}>
      {children}
    </button>
  );
};

const Card: React.FC<{ children: React.ReactNode; className?: string; onClick?: () => void }> = ({ children, className = '', onClick }) => (
  <div 
    onClick={onClick} 
    className={`bg-white rounded-xl border border-slate-200 shadow-sm p-4 ${onClick ? 'cursor-pointer hover:border-indigo-300 hover:shadow-md transition-all' : ''} ${className}`}
  >
    {children}
  </div>
);

const Badge: React.FC<{ status: string; variant?: 'green' | 'red' | 'gray' | 'blue' }> = ({ status, variant = 'gray' }) => {
  const colors = {
    green: "bg-emerald-100 text-emerald-700",
    red: "bg-rose-100 text-rose-700",
    gray: "bg-slate-100 text-slate-700",
    blue: "bg-indigo-100 text-indigo-700"
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider ${colors[variant]}`}>
      {status}
    </span>
  );
};

const Modal: React.FC<{ title: string; children: React.ReactNode; onClose: () => void }> = ({ title, children, onClose }) => (
  <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
      <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <h3 className="font-bold text-slate-900">{title}</h3>
        <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600">
          <Icons.XMark className="w-6 h-6" />
        </button>
      </div>
      <div className="p-6 max-h-[70vh] overflow-y-auto">
        {children}
      </div>
    </div>
  </div>
);

// --- Helper Functions ---

const toBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
});

const openGoogleMaps = (location: string) => {
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`, '_blank');
};

// --- Application Screens ---

type AppView = 'auth' | 'dashboard' | 'jobs' | 'wallet' | 'admin_users' | 'admin_requests' | 'admin_history' | 'support' | 'my_enrolled_jobs';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<AppView>('auth');
  const [isSignup, setIsSignup] = useState(false);
  const [loginRole, setLoginRole] = useState<UserRole>(UserRole.WORKER);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showQrWarning, setShowQrWarning] = useState(false);

  useEffect(() => {
    setJobs(db.getJobs());
    setEnrollments(db.getEnrollments());
    setWithdrawals(db.getWithdrawals());
    setUsers(db.getUsers());
  }, []);

  const handleLogin = (email: string, password?: string) => {
    const normalizedEmail = email.toLowerCase();
    if (loginRole === UserRole.ADMIN) {
      if (normalizedEmail === 'crewmp54@gmail.com' && password === 'MaDhAv@2006mpmp@2006') {
        const adminUser = users.find(u => u.email.toLowerCase() === normalizedEmail && u.role === UserRole.ADMIN);
        if (adminUser) { setUser(adminUser); setView('dashboard'); return; }
      }
      alert('Invalid admin credentials.'); return;
    }
    const found = users.find(u => u.email.toLowerCase() === normalizedEmail && u.role === UserRole.WORKER);
    if (found) { setUser(found); setView('dashboard'); } 
    else { alert('Worker account not found. Please register.'); }
  };

  const handleSignup = async (name: string, email: string, phone: string) => {
    setIsSubmitting(true);
    const newUser: User = { id: Math.random().toString(36).substr(2, 9), name, email, phone, role: UserRole.WORKER, balance: 0 };
    const updated = [...users, newUser];
    setUsers(updated);
    db.saveUsers(updated);
    setUser(newUser);
    setView('dashboard');
    setIsSubmitting(false);
    alert('Registration successful! Welcome to ' + APP_NAME + '.');
  };

  const handleLogout = () => {
    setUser(null); setView('auth'); setIsSignup(false); setLoginRole(UserRole.WORKER); setShowLogoutConfirm(false);
  };

  const handleQrUpload = async (file: File) => {
    if (!user) return;
    try {
        const base64 = await toBase64(file);
        const updatedUsers = users.map(u => u.id === user.id ? { ...u, qrCode: base64 } : u);
        setUsers(updatedUsers);
        db.saveUsers(updatedUsers);
        setUser({ ...user, qrCode: base64 });
        alert("UPI QR Code updated successfully.");
    } catch (e) { alert("Error uploading QR Code."); }
  };

  const enrollInJob = async (jobId: string) => {
    if (!user) return;
    if (user.role === UserRole.WORKER && !user.qrCode) {
        setShowQrWarning(true);
        return;
    }
    const job = jobs.find(j => j.id === jobId);
    if (!job || job.status === JobStatus.CLOSED) return;
    if (enrollments.some(e => e.jobId === jobId && e.userId === user.id)) return;

    setIsSubmitting(true);
    const newEnrollment: Enrollment = { id: Math.random().toString(36).substr(2, 9), userId: user.id, jobId: jobId, enrolledAt: new Date().toISOString() };
    const updatedJobs = jobs.map(j => {
      if (j.id === jobId) {
        const newCount = j.enrolledCount + 1;
        return { ...j, enrolledCount: newCount, status: newCount >= j.maxWorkers ? JobStatus.CLOSED : j.status };
      }
      return j;
    });
    const newEnrollments = [...enrollments, newEnrollment];
    setEnrollments(newEnrollments);
    setJobs(updatedJobs);
    db.saveEnrollments(newEnrollments);
    db.saveJobs(updatedJobs);
    setIsSubmitting(false);
    alert('Successfully enrolled!');
  };

  const cancelEnrollment = async (jobId: string) => {
    if (!user) return;
    const enrollment = enrollments.find(e => e.jobId === jobId && e.userId === user.id);
    if (!enrollment) return;
    if (!confirm("Are you sure you want to cancel your enrollment?")) return;

    setIsSubmitting(true);
    const newEnrollments = enrollments.filter(e => e.id !== enrollment.id);
    const updatedJobs = jobs.map(j => {
      if (j.id === jobId) {
        const newCount = Math.max(0, j.enrolledCount - 1);
        return { ...j, enrolledCount: newCount, status: newCount < j.maxWorkers ? JobStatus.OPEN : j.status };
      }
      return j;
    });
    setEnrollments(newEnrollments);
    setJobs(updatedJobs);
    db.saveEnrollments(newEnrollments);
    db.saveJobs(updatedJobs);
    setIsSubmitting(false);
    alert('Enrollment cancelled.');
  };

  const createJob = async (title: string, date: string, time: string, location: string, pay: number, max: number) => {
    const newJob: Job = { id: Math.random().toString(36).substr(2, 9), title, description: "", date, time, location, pay, maxWorkers: max, enrolledCount: 0, status: JobStatus.OPEN };
    const updated = [newJob, ...jobs];
    setJobs(updated);
    db.saveJobs(updated);
  };

  const updateJob = (jobId: string, updates: Partial<Job>) => {
    const updated = jobs.map(j => j.id === jobId ? { ...j, ...updates } : j);
    setJobs(updated);
    db.saveJobs(updated);
  };

  const updateJobStatus = (jobId: string, status: JobStatus) => {
    const updated = jobs.map(j => j.id === jobId ? { ...j, status } : j);
    setJobs(updated);
    db.saveJobs(updated);
  };

  const deleteJob = (jobId: string) => {
    if(!confirm("Delete this job listing permanently?")) return;
    const updatedJobs = jobs.filter(j => j.id !== jobId);
    const updatedEnrollments = enrollments.filter(e => e.jobId !== jobId);
    setJobs(updatedJobs);
    setEnrollments(updatedEnrollments);
    db.saveJobs(updatedJobs);
    db.saveEnrollments(updatedEnrollments);
  };

  const requestWithdrawal = async (amount: number) => {
    if (!user || amount > user.balance) return;
    setIsSubmitting(true);
    const request: WithdrawalRequest = { id: Math.random().toString(36).substr(2, 9), userId: user.id, amount, status: WithdrawalStatus.PENDING, createdAt: new Date().toISOString() };
    const updated = [...withdrawals, request];
    setWithdrawals(updated);
    db.saveWithdrawals(updated);
    setIsSubmitting(false);
    alert('Withdrawal request submitted.');
  };

  const processWithdrawal = (id: string, approve: boolean) => {
    const updatedRequests = withdrawals.map(w => {
      if (w.id === id) {
        const newStatus = approve ? WithdrawalStatus.APPROVED : WithdrawalStatus.REJECTED;
        if (approve) {
          const updatedUsers = users.map(u => u.id === w.userId ? { ...u, balance: Math.max(0, u.balance - w.amount) } : u);
          setUsers(updatedUsers);
          db.saveUsers(updatedUsers);
          if (user && user.id === w.userId) setUser(prev => prev ? ({ ...prev, balance: Math.max(0, prev.balance - w.amount) }) : null);
        }
        return { ...w, status: newStatus };
      }
      return w;
    });
    setWithdrawals(updatedRequests);
    db.saveWithdrawals(updatedRequests);
  };

  const addEarnings = (userId: string, amount: number) => {
    const updatedUsers = users.map(u => u.id === userId ? { ...u, balance: u.balance + amount } : u);
    setUsers(updatedUsers);
    db.saveUsers(updatedUsers);
    if (user && user.id === userId) setUser(prev => prev ? ({ ...prev, balance: prev.balance + amount }) : null);
  };

  if (view === 'auth') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
        <Card className="max-w-md w-full p-8">
          <div className="text-center mb-6"><h1 className="text-3xl font-bold text-indigo-600 mb-2">{APP_NAME}</h1><p className="text-slate-500">{isSignup ? 'Create your worker profile' : 'Catering Staff Management'}</p></div>
          {!isSignup && (
            <div className="flex bg-slate-100 p-1 rounded-lg mb-6">
              <button onClick={() => setLoginRole(UserRole.WORKER)} className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all ${loginRole === UserRole.WORKER ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500'}`}>Worker</button>
              <button onClick={() => setLoginRole(UserRole.ADMIN)} className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all ${loginRole === UserRole.ADMIN ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500'}`}>Admin</button>
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; if (isSignup) { handleSignup((f.elements.namedItem('name') as HTMLInputElement).value, (f.elements.namedItem('email') as HTMLInputElement).value, (f.elements.namedItem('phone') as HTMLInputElement).value); } else { handleLogin((f.elements.namedItem('email') as HTMLInputElement).value, (f.elements.namedItem('password') as HTMLInputElement | null)?.value); } }}>
            <div className="space-y-4">
              {isSignup && (<><div><label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label><input name="name" type="text" className="w-full px-4 py-2 rounded-lg border focus:ring-2 focus:ring-indigo-500" required /></div><div><label className="block text-sm font-medium text-slate-700 mb-1">Phone Number</label><input name="phone" type="tel" className="w-full px-4 py-2 rounded-lg border focus:ring-2 focus:ring-indigo-500" required /></div></>)}
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label><input name="email" type="email" className="w-full px-4 py-2 rounded-lg border focus:ring-2 focus:ring-indigo-500" required /></div>
              {!isSignup && loginRole === UserRole.ADMIN && (<div><label className="block text-sm font-medium text-slate-700 mb-1">Admin Password</label><input name="password" type="password" className="w-full px-4 py-2 rounded-lg border focus:ring-2 focus:ring-indigo-500" required /></div>)}
              <Button type="submit" disabled={isSubmitting} className="w-full py-3 text-lg">{isSubmitting ? 'Processing...' : (isSignup ? 'Register' : 'Sign In')}</Button>
            </div>
          </form>
          <div className="mt-6 text-center"><button onClick={() => { setIsSignup(!isSignup); setLoginRole(UserRole.WORKER); }} className="text-indigo-600 font-medium hover:underline text-sm">{isSignup ? 'Already have an account? Sign In' : 'Need an account? Sign Up as Worker'}</button></div>
        </Card>
      </div>
    );
  }

  const isAdmin = user?.role === UserRole.ADMIN;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {showLogoutConfirm && (
        <Modal title="Logout Confirmation" onClose={() => setShowLogoutConfirm(false)}>
          <div className="text-center"><p className="text-slate-600 mb-6">Are you sure you want to exit and logout?</p>
            <div className="flex gap-4"><Button variant="secondary" className="flex-1" onClick={() => setShowLogoutConfirm(false)}>Cancel</Button><Button variant="danger" className="flex-1" onClick={handleLogout}>Logout</Button></div>
          </div>
        </Modal>
      )}

      {showQrWarning && (
        <Modal title="Action Required: Upload UPI QR" onClose={() => setShowQrWarning(false)}>
          <div className="text-center flex flex-col items-center">
            <Icons.Wallet className="w-16 h-16 text-amber-500 mb-4" />
            <p className="text-slate-700 font-medium mb-6">Before you can enroll in any job, you must upload your UPI QR code so we can process your payments.</p>
            <Button variant="primary" className="w-full" onClick={() => { setShowQrWarning(false); setView('dashboard'); }}>Go to Home to Upload</Button>
          </div>
        </Modal>
      )}

      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t md:relative md:w-64 md:border-t-0 md:border-r z-50">
        <div className="flex flex-row justify-around p-2 md:flex-col md:justify-start md:h-screen md:p-4">
          <div className="hidden md:block mb-8 px-2"><h2 className="text-2xl font-bold text-indigo-600">{APP_NAME}</h2><p className="text-xs text-slate-400">Staff Portal</p></div>
          <div className="flex flex-row justify-around w-full md:flex-col md:gap-2">
            <NavButton icon={<Icons.Dashboard className="w-6 h-6"/>} label="Home" active={view === 'dashboard'} onClick={() => setView('dashboard')} />
            <NavButton icon={<Icons.Briefcase className="w-6 h-6"/>} label="Jobs" active={view === 'jobs'} onClick={() => setView('jobs')} />
            {!isAdmin ? (
                <>
                    <NavButton icon={<Icons.Wallet className="w-6 h-6"/>} label="Wallet" active={view === 'wallet'} onClick={() => setView('wallet')} />
                    <NavButton icon={<Icons.Check className="w-6 h-6"/>} label="Support" active={view === 'support'} onClick={() => setView('support')} />
                    <NavButton icon={<Icons.Check className="w-6 h-6"/>} label="My Enrolled Jobs" active={view === 'my_enrolled_jobs'} onClick={() => setView('my_enrolled_jobs')} />
                </>
            ) : (
                <>
                    <NavButton icon={<Icons.Users className="w-6 h-6"/>} label="Staff" active={view === 'admin_users'} onClick={() => setView('admin_users')} />
                    <NavButton icon={<Icons.Check className="w-6 h-6"/>} label="History" active={view === 'admin_history'} onClick={() => setView('admin_history')} />
                    <NavButton icon={<Icons.Plus className="w-6 h-6"/>} label="Payouts" active={view === 'admin_requests'} onClick={() => setView('admin_requests')} />
                </>
            )}
            <button onClick={() => setShowLogoutConfirm(true)} className="flex flex-col items-center justify-center p-2 text-slate-500 hover:text-rose-600 md:flex-row md:justify-start md:gap-3 md:px-3 md:py-2 md:mt-auto md:rounded-lg">
              <Icons.Logout className="w-6 h-6"/><span className="text-[10px] md:text-sm font-medium">Exit</span>
            </button>
          </div>
        </div>
      </nav>

      <main className="flex-1 pb-24 md:pb-0 overflow-y-auto max-h-screen">
        <header className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between z-40">
          <h1 className="text-xl font-bold capitalize">{view.replace('_', ' ')}</h1>
          <div className="flex items-center gap-3"><div className="text-right hidden sm:block"><p className="text-sm font-bold">{user?.name}</p><p className="text-xs text-slate-500">{user?.role}</p></div><img src={`https://picsum.photos/seed/${user?.id}/100`} className="w-10 h-10 rounded-full border-2 border-indigo-100" /></div>
        </header>
        <div className="p-6 max-w-5xl mx-auto">
          {view === 'dashboard' && <Dashboard user={user!} jobs={jobs} enrollments={enrollments} isAdmin={isAdmin} setView={setView} withdrawals={withdrawals} users={users} onQrUpload={handleQrUpload} />}
          {view === 'jobs' && <JobsView user={user!} jobs={jobs} enrollments={enrollments} users={users} isAdmin={isAdmin} onEnroll={enrollInJob} onCancelEnroll={cancelEnrollment} onCreate={createJob} onUpdateJob={updateJob} onStatusUpdate={updateJobStatus} onDelete={deleteJob} isAiLoading={isAiLoading} isSubmitting={isSubmitting} />}
          {view === 'my_enrolled_jobs' && <MyEnrolledJobsView user={user!} jobs={jobs} enrollments={enrollments} onCancelEnroll={cancelEnrollment} />}
          {view === 'wallet' && <WalletView user={user!} withdrawals={withdrawals} onRequest={requestWithdrawal} isSubmitting={isSubmitting} />}
          {view === 'admin_users' && <AdminUsers users={users} jobs={jobs} enrollments={enrollments} onAddEarnings={addEarnings} />}
          {view === 'admin_history' && <AdminHistory enrollments={enrollments} users={users} jobs={jobs} />}
          {view === 'admin_requests' && <AdminWithdrawals withdrawals={withdrawals} users={users} onProcess={processWithdrawal} />}
          {view === 'support' && <SupportView user={user!} isSubmitting={isSubmitting} setIsSubmitting={setIsSubmitting} />}
        </div>
      </main>
    </div>
  );
}

const MyEnrolledJobsView: React.FC<{ user: User, jobs: Job[], enrollments: Enrollment[], onCancelEnroll: (id: string) => Promise<void> }> = ({ user, jobs, enrollments, onCancelEnroll }) => {
  const myEnrolledJobs = jobs.filter(job => enrollments.some(e => e.jobId === job.id && e.userId === user.id));
  return (
    <div className="space-y-6"><h2 className="text-2xl font-bold">My Enrolled Jobs</h2>
      {myEnrolledJobs.length === 0 ? (<div className="py-20 text-center"><Icons.Briefcase className="w-16 h-16 text-slate-200 mx-auto mb-4"/><p className="text-slate-500 font-medium">You haven't enrolled in any jobs yet.</p></div>) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">{myEnrolledJobs.map(job => (
            <Card key={job.id} className="flex flex-col h-full border-t-4 border-t-emerald-500">
              <div className="flex justify-between items-start mb-4"><div className="flex-1"><h3 className="font-bold text-lg leading-tight mb-1">{job.title}</h3><div className="flex items-center gap-2"><p className="text-sm text-emerald-600 font-semibold">{job.location}</p><button onClick={() => openGoogleMaps(job.location)} className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded hover:bg-slate-200 font-bold">View Location</button></div></div><Badge status={job.status} variant={job.status === JobStatus.OPEN ? 'green' : 'red'} /></div>
              <div className="grid grid-cols-2 gap-y-4 mb-6 bg-slate-50 p-4 rounded-lg"><div className="text-xs text-slate-500 font-bold uppercase">Date</div><div className="text-sm text-slate-900">{job.date}</div><div className="text-xs text-slate-500 font-bold uppercase">Time</div><div className="text-sm text-slate-900">{job.time}</div><div className="text-xs text-slate-500 font-bold uppercase">Pay</div><div className="text-sm text-emerald-600 font-black">INR {job.pay}</div><div className="text-xs text-slate-500 font-bold uppercase">Staff</div><div className="text-sm text-slate-900">{job.enrolledCount} / {job.maxWorkers}</div></div>
              <div className="mt-auto pt-4 border-t border-slate-100"><Button variant="danger" className="w-full" onClick={() => onCancelEnroll(job.id)}>Cancel Enrollment</Button></div>
            </Card>
          ))}</div>)}
    </div>
  );
};

function NavButton({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (<button onClick={onClick} className={`flex flex-col items-center justify-center p-2 transition-colors md:flex-row md:justify-start md:gap-3 md:px-3 md:py-2 md:rounded-lg ${active ? 'text-indigo-600 bg-indigo-50' : 'text-slate-500 hover:text-indigo-600 hover:bg-slate-50'}`}>{icon}<span className="text-[10px] md:text-sm font-medium">{label}</span></button>);
}

const Dashboard: React.FC<{ user: User, jobs: Job[], enrollments: Enrollment[], isAdmin: boolean, setView: any, withdrawals: WithdrawalRequest[], users: User[], onQrUpload: (f: File) => void }> = ({ user, jobs, enrollments, isAdmin, setView, withdrawals, users, onQrUpload }) => {
  const myEnrollments = enrollments.filter(e => e.userId === user.id);
  const openJobs = jobs.filter(j => j.status === JobStatus.OPEN);
  const totalWorkers = users.filter(u => u.role === UserRole.WORKER).length;
  return (
    <div className="space-y-6">
      {!isAdmin && (<Card className="flex flex-col md:flex-row items-center gap-6 bg-indigo-50 border-indigo-100">
              <div className="w-32 h-32 bg-white rounded-xl border-2 border-dashed flex flex-col items-center justify-center relative overflow-hidden group">
                  {user.qrCode ? <img src={user.qrCode} className="w-full h-full object-contain" /> : <Icons.Plus className="w-8 h-8 text-slate-300" />}
                  <label className="absolute inset-0 bg-black/40 text-white flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer text-[10px] font-bold text-center p-2">
                      <Icons.Plus className="w-5 h-5 mb-1" /> {user.qrCode ? 'Update UPI QR' : 'Upload UPI QR'}
                      <input type="file" className="hidden" accept="image/*" onChange={(e) => e.target.files?.[0] && onQrUpload(e.target.files[0])} />
                  </label>
              </div><div className="flex-1 text-center md:text-left"><h3 className="text-lg font-bold text-indigo-900">Your UPI QR CODE</h3><p className="text-sm text-indigo-700/80 mb-4">Upload your UPI QR code for payments.</p><Button variant="ghost" className="text-indigo-600 h-auto p-0 text-xs font-bold" onClick={() => document.querySelector<HTMLInputElement>('input[type="file"]')?.click()}>{user.qrCode ? 'Change QR' : 'Click to Upload'}</Button></div>
          </Card>)}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {isAdmin ? (<><StatCard onClick={() => setView('admin_users')} label="Total Staff" value={totalWorkers.toString()} icon={<Icons.Users className="text-indigo-600 w-8 h-8"/>}/><StatCard onClick={() => setView('jobs')} label="Open Jobs" value={openJobs.length.toString()} icon={<Icons.Briefcase className="text-indigo-600 w-8 h-8"/>}/><StatCard onClick={() => setView('admin_requests')} label="Payout Requests" value={withdrawals.filter(w => w.status === WithdrawalStatus.PENDING).length.toString()} icon={<Icons.Wallet className="text-rose-600 w-8 h-8"/>}/></>) 
        : (<><StatCard onClick={() => setView('wallet')} label="Balance" value={`INR ${user.balance}`} icon={<Icons.Wallet className="text-emerald-600 w-8 h-8"/>}/><StatCard onClick={() => setView('my_enrolled_jobs')} label="My Enrollments" value={myEnrollments.length.toString()} icon={<Icons.Check className="text-indigo-600 w-8 h-8"/>}/><StatCard onClick={() => setView('jobs')} label="Available" value={openJobs.length.toString()} icon={<Icons.Briefcase className="text-indigo-600 w-8 h-8"/>}/></>)}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <section><div className="flex justify-between mb-4"><h3 className="font-bold text-lg">Upcoming Jobs</h3><button onClick={() => setView('jobs')} className="text-indigo-600 text-sm font-semibold">View All</button></div><Card className="p-0 overflow-hidden divide-y" onClick={() => setView('jobs')}>{jobs.slice(0, 3).map(job => (<div key={job.id} className="flex items-center gap-4 p-4 hover:bg-slate-50"><div className="bg-slate-100 p-2 rounded text-center min-w-[60px]"><p className="text-[9px] uppercase font-bold text-slate-500">{new Date(job.date).toLocaleString('en-US', { month: 'short' })}</p><p className="text-lg font-black text-indigo-600 leading-none">{new Date(job.date).getDate()}</p></div><div className="flex-1"><p className="font-bold text-sm truncate">{job.title}</p><p className="text-[11px] text-slate-500">{job.location}</p></div><Badge status={job.status} variant={job.status === JobStatus.OPEN ? 'green' : 'red'} /></div>))}</Card></section>
        <section><div className="flex justify-between mb-4"><h3 className="font-bold text-lg">{isAdmin ? "Recent Requests" : "Recent Activity"}</h3><button onClick={() => setView(isAdmin ? 'admin_requests' : 'wallet')} className="text-indigo-600 text-sm font-semibold">Manage</button></div><Card className="p-0 overflow-hidden divide-y" onClick={() => setView(isAdmin ? 'admin_requests' : 'wallet')}>{(isAdmin ? withdrawals : withdrawals.filter(w => w.userId === user.id)).slice(0, 4).map(w => (<div key={w.id} className="p-4 flex justify-between"><div><p className="font-semibold text-sm">{isAdmin ? users.find(u => u.id === w.userId)?.name : "Withdrawal"}</p><p className="text-[10px] text-slate-500">{new Date(w.createdAt).toLocaleDateString()}</p></div><div className="text-right"><p className="font-bold text-sm">INR {w.amount}</p><p className={`text-[10px] font-bold uppercase ${w.status === WithdrawalStatus.PENDING ? 'text-amber-500' : w.status === WithdrawalStatus.REJECTED ? 'text-rose-600' : 'text-emerald-500'}`}>{w.status}</p></div></div>))}</Card></section>
      </div>
    </div>
  );
};

const StatCard = ({ label, value, icon, onClick }: { label: string, value: string, icon: React.ReactNode, onClick?: () => void }) => (<Card onClick={onClick} className="flex items-center gap-4"><div className="p-3 bg-slate-50 rounded-xl">{icon}</div><div><p className="text-xs font-semibold text-slate-500 uppercase">{label}</p><p className="text-2xl font-black">{value}</p></div></Card>);

const JobsView: React.FC<{ user: User, jobs: Job[], enrollments: Enrollment[], users: User[], isAdmin: boolean, onEnroll: (id: string) => Promise<void>, onCancelEnroll: (id: string) => Promise<void>, onCreate: (t: string, d: string, tm: string, l: string, p: number, m: number) => void, onUpdateJob: (id: string, u: Partial<Job>) => void, onStatusUpdate: (id: string, s: JobStatus) => void, onDelete: (id: string) => void, isAiLoading: boolean, isSubmitting: boolean }> = ({ user, jobs, enrollments, users, isAdmin, onEnroll, onCancelEnroll, onCreate, onUpdateJob, onStatusUpdate, onDelete, isAiLoading, isSubmitting }) => {
  const [showForm, setShowForm] = useState<'create' | 'edit' | null>(null);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);

  const handleStatusToggle = (job: Job) => {
    if (job.status === JobStatus.OPEN) {
      if (confirm("Are you sure you want to CLOSE this job? Workers will no longer be able to enroll.")) {
        onStatusUpdate(job.id, JobStatus.CLOSED);
      }
    } else { onStatusUpdate(job.id, JobStatus.OPEN); }
  };

  return (
    <div className="space-y-6"><div className="flex justify-between items-center"><h2 className="text-2xl font-bold">Event Opportunities</h2>{isAdmin && <Button onClick={() => setShowForm('create')} variant="primary"><Icons.Plus className="w-5 h-5"/> New Job</Button>}</div>
      {showForm && (<Card className="border-indigo-100 bg-indigo-50/30 p-6 animate-in slide-in-from-top duration-300"><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; const title = (f.elements.namedItem('title') as HTMLInputElement).value; const date = (f.elements.namedItem('date') as HTMLInputElement).value; const time = (f.elements.namedItem('time') as HTMLInputElement).value; const loc = (f.elements.namedItem('location') as HTMLInputElement).value; const pay = Number((f.elements.namedItem('pay') as HTMLInputElement).value); const max = Number((f.elements.namedItem('max') as HTMLInputElement).value); if (showForm === 'edit' && editingJob) { onUpdateJob(editingJob.id, { title, date, time, location: loc, pay, maxWorkers: max }); } else { onCreate(title, date, time, loc, pay, max); } setShowForm(null); setEditingJob(null); }}>
            <h3 className="font-bold text-lg mb-2">{showForm === 'edit' ? 'Edit Event' : 'Create New Event'}</h3><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div className="col-span-full"><label className="block text-sm font-semibold mb-1">Event Title</label><input name="title" defaultValue={editingJob?.title} required className="w-full px-3 py-2 rounded border focus:ring-2 focus:ring-indigo-500" /></div><div><label className="block text-sm font-semibold mb-1">Date</label><input name="date" type="date" defaultValue={editingJob?.date} required className="w-full px-3 py-2 rounded border" /></div><div><label className="block text-sm font-semibold mb-1">Time</label><input name="time" defaultValue={editingJob?.time} required className="w-full px-3 py-2 rounded border" /></div><div><label className="block text-sm font-semibold mb-1">Location</label><input name="location" defaultValue={editingJob?.location} required className="w-full px-3 py-2 rounded border" /></div><div><div className="flex gap-4"><div className="flex-1"><label className="block text-sm font-semibold mb-1">Pay</label><input name="pay" type="number" defaultValue={editingJob?.pay} required className="w-full px-3 py-2 rounded border" /></div><div className="flex-1"><label className="block text-sm font-semibold mb-1">Max Staff</label><input name="max" type="number" defaultValue={editingJob?.maxWorkers} required className="w-full px-3 py-2 rounded border" /></div></div></div></div>
            <div className="flex gap-2 justify-end pt-4"><Button variant="secondary" onClick={() => { setShowForm(null); setEditingJob(null); }}>Cancel</Button><Button type="submit">Save Job</Button></div></form></Card>)}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">{jobs.map(job => {
          const isEnrolled = enrollments.some(e => e.jobId === job.id && e.userId === user.id);
          const jobEnrollments = enrollments.filter(e => e.jobId === job.id);
          const isExpanded = expandedJobId === job.id;
          return (<Card key={job.id} className="flex flex-col h-full border-t-4 border-t-indigo-500">
              <div className="flex justify-between items-start mb-4"><div className="flex-1"><h3 className="font-bold text-lg truncate leading-tight mb-1">{job.title}</h3><div className="flex items-center gap-2"><p className="text-sm text-indigo-600 font-semibold truncate">{job.location}</p><button onClick={() => openGoogleMaps(job.location)} className="text-[10px] bg-slate-100 px-2 py-0.5 rounded font-bold">View Location</button></div></div><Badge status={job.status} variant={job.status === JobStatus.OPEN ? 'green' : 'red'} /></div>
              <div className="grid grid-cols-2 gap-y-4 mb-6 bg-slate-50 p-4 rounded-lg"><div className="text-xs text-slate-500 font-bold uppercase">Date</div><div className="text-sm text-slate-900">{job.date}</div><div className="text-xs text-slate-500 font-bold uppercase">Time</div><div className="text-sm text-slate-900">{job.time}</div><div className="text-xs text-slate-500 font-bold uppercase">Pay</div><div className="text-sm text-emerald-600 font-black">INR {job.pay}</div><div className="text-xs text-slate-500 font-bold uppercase">Staff</div><div className="text-sm text-slate-900">{job.enrolledCount} / {job.maxWorkers}</div></div>
              {isAdmin && (<div className="mb-4"><button onClick={() => setExpandedJobId(isExpanded ? null : job.id)} className="w-full text-xs font-bold text-indigo-600 bg-indigo-50 p-2 rounded flex justify-between"><span>{isExpanded ? 'Hide Staff' : 'View Staff'}</span><span>{jobEnrollments.length} workers</span></button>
                  {isExpanded && (<div className="mt-2 bg-slate-50 rounded p-2 max-h-40 overflow-y-auto border divide-y">{jobEnrollments.map(en => { const staff = users.find(u => u.id === en.userId); return ( staff && <div key={en.id} className="flex items-center gap-2 py-2"><img src={`https://picsum.photos/seed/${staff.id}/100`} className="w-6 h-6 rounded-full" /><p className="text-[11px] font-bold truncate flex-1">{staff.name}</p></div> ); })}</div>)}</div>)}
              <div className="mt-auto pt-4 flex flex-col gap-2 border-t">{isAdmin ? (<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => { setEditingJob(job); setShowForm('edit'); }}>Edit</Button><Button variant="ghost" className="flex-1 border" onClick={() => handleStatusToggle(job)}>{job.status === JobStatus.OPEN ? 'Close' : 'Open'}</Button><Button variant="danger" onClick={() => onDelete(job.id)}><Icons.XMark className="w-5 h-5"/></Button></div>) : (<div className="space-y-2"><Button variant={isEnrolled ? "success" : "primary"} disabled={(!isEnrolled && job.status === JobStatus.CLOSED) || isSubmitting} onClick={() => isEnrolled ? null : onEnroll(job.id)} className="w-full">{isEnrolled ? (<><Icons.Check className="w-5 h-5"/> Enrolled</>) : job.status === JobStatus.CLOSED ? 'Currently Unavailable' : 'Enroll Now'}</Button>{isEnrolled && <Button variant="danger" className="w-full" onClick={() => onCancelEnroll(job.id)}>Cancel Enrollment</Button>}</div>)}</div></Card>);})}</div>
    </div>
  );
};

const WalletView: React.FC<{ user: User, withdrawals: WithdrawalRequest[], onRequest: (a: number) => void, isSubmitting: boolean }> = ({ user, withdrawals, onRequest, isSubmitting }) => {
  const [amount, setAmount] = useState<string>('');
  return (
    <div className="space-y-6"><Card className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white p-8 relative overflow-hidden"><div className="relative z-10"><p className="text-sm font-semibold opacity-80 mb-1">Balance</p><p className="text-5xl font-black mb-6">INR {user.balance}</p><div className="flex gap-4"><input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white outline-none w-32" /><Button variant="success" onClick={() => { const val = Number(amount); if(val > 0 && val <= user.balance) { onRequest(val); setAmount(''); } else alert('Invalid amount.'); }} disabled={isSubmitting || !amount || Number(amount) <= 0 || Number(amount) > user.balance}>{isSubmitting ? 'Requesting...' : 'Withdraw'}</Button></div></div><Icons.Wallet className="absolute -right-8 -bottom-8 w-48 h-48 opacity-10" /></Card>
      <section><h3 className="font-bold text-lg mb-4">History</h3><Card className="divide-y p-0 overflow-hidden">{withdrawals.filter(w => w.userId === user.id).reverse().map(w => (<div key={w.id} className="p-4 flex justify-between"><div><p className="font-bold">Withdrawal</p><p className="text-xs text-slate-500">{new Date(w.createdAt).toLocaleString()}</p></div><div className="text-right"><p className="font-black text-rose-500">-INR {w.amount}</p><p className={`text-xs font-bold uppercase ${w.status === WithdrawalStatus.PENDING ? 'text-amber-500' : w.status === WithdrawalStatus.APPROVED ? 'text-emerald-500' : 'text-rose-600'}`}>{w.status}</p></div></div>))}</Card></section>
    </div>
  );
};

const AdminUsers: React.FC<{ users: User[], onAddEarnings: (id: string, a: number) => void, jobs: Job[], enrollments: Enrollment[] }> = ({ users, onAddEarnings, jobs, enrollments }) => {
  const [selectedUserForPay, setSelectedUserForPay] = useState<string | null>(null);
  const [amount, setAmount] = useState<number>(0);
  const [historyUser, setHistoryUser] = useState<User | null>(null);
  const [viewingQr, setViewingQr] = useState<string | null>(null);
  const workers = users.filter(u => u.role === UserRole.WORKER);
  return (
    <div className="space-y-6"><h2 className="text-2xl font-bold">Staff</h2><Card className="p-0 overflow-hidden"><table className="w-full text-left"><thead className="bg-slate-50 border-b"><tr><th className="px-4 py-3 text-xs font-bold text-slate-500 uppercase">Worker</th><th className="px-4 py-3 text-xs font-bold text-slate-500 uppercase text-right">Actions</th></tr></thead><tbody className="divide-y">{workers.map(u => (<tr key={u.id} className="hover:bg-slate-50"><td className="px-4 py-4"><div className="flex items-center gap-3"><img src={`https://picsum.photos/seed/${u.id}/100`} className="w-8 h-8 rounded-full" /><div><div className="flex items-center gap-2"><p className="font-bold text-sm">{u.name}</p>{u.qrCode && <button onClick={() => setViewingQr(u.qrCode!)} className="text-[9px] bg-indigo-100 text-indigo-700 px-1 rounded">UPI QR</button>}</div><p className="text-xs text-slate-500">INR {u.balance}</p></div></div></td><td className="px-4 py-4"><div className="flex items-center justify-end gap-2">{selectedUserForPay === u.id ? <div className="flex items-center gap-2"><input type="number" className="w-20 px-2 py-1 border rounded text-sm outline-none" onChange={(e) => setAmount(Number(e.target.value))} /><Button variant="success" className="px-2 py-1 text-xs" onClick={() => { onAddEarnings(u.id, amount); setSelectedUserForPay(null); setAmount(0); }}>Apply</Button><Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setSelectedUserForPay(null)}>X</Button></div> : <><Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => setHistoryUser(u)}>History</Button><Button variant="primary" className="px-3 py-1 text-xs" onClick={() => setSelectedUserForPay(u.id)}>Add Pay</Button></>}</div></td></tr>))}</tbody></table></Card>
      {viewingQr && <Modal title="Staff UPI QR Code" onClose={() => setViewingQr(null)}><div className="flex justify-center"><img src={viewingQr} className="w-64 h-64 object-contain rounded-xl" /></div></Modal>}
      {historyUser && <Modal title={`History: ${historyUser.name}`} onClose={() => setHistoryUser(null)}><div className="space-y-4">{enrollments.filter(e => e.userId === historyUser.id).map(en => { const job = jobs.find(j => j.id === en.jobId); return ( <div key={en.id} className="flex justify-between p-3 border rounded-lg"><div><p className="font-bold text-sm">{job?.title || 'Event'}</p><p className="text-xs text-slate-500">{job?.date}</p></div><div className="text-right font-black text-emerald-600">INR {job?.pay || 0}</div></div> ); })}</div></Modal>}
    </div>
  );
};

const AdminHistory: React.FC<{ enrollments: Enrollment[], users: User[], jobs: Job[] }> = ({ enrollments, users, jobs }) => (
    <div className="space-y-6"><h2 className="text-2xl font-bold">All Enrollments</h2><Card className="p-0 overflow-hidden"><table className="w-full text-left text-sm"><thead className="bg-slate-50 border-b"><tr><th className="px-4 py-3 font-bold text-slate-500 uppercase">Worker</th><th className="px-4 py-3 font-bold text-slate-500 uppercase">Event</th><th className="px-4 py-3 font-bold text-slate-500 uppercase text-right">Date</th></tr></thead><tbody className="divide-y">{enrollments.slice().reverse().map(en => ( <tr key={en.id} className="hover:bg-slate-50"><td className="px-4 py-4">{users.find(u => u.id === en.userId)?.name || 'Worker'}</td><td className="px-4 py-4">{jobs.find(j => j.id === en.jobId)?.title || 'Event'}</td><td className="px-4 py-4 text-right text-xs text-slate-500">{new Date(en.enrolledAt).toLocaleDateString()}</td></tr> ))}</tbody></table></Card></div>
);

const AdminWithdrawals: React.FC<{ withdrawals: WithdrawalRequest[], users: User[], onProcess: (id: string, app: boolean) => void }> = ({ withdrawals, users, onProcess }) => {
  const [approving, setApproving] = useState<WithdrawalRequest | null>(null);
  const pending = withdrawals.filter(w => w.status === WithdrawalStatus.PENDING).reverse();
  return (
    <div className="space-y-8"><section><h2 className="text-2xl font-bold mb-4">Payout Requests</h2><div className="grid grid-cols-1 md:grid-cols-2 gap-6">{pending.map(w => { const u = users.find(usr => usr.id === w.userId); return ( <Card key={w.id} className="flex justify-between items-center border-l-4 border-l-amber-500"><div className="flex items-center gap-3"><img src={`https://picsum.photos/seed/${u?.id}/100`} className="w-10 h-10 rounded-full" /><div><p className="font-bold text-sm">{u?.name}</p><p className="text-xs text-slate-500">Bal: INR {u?.balance}</p></div></div><div className="text-right flex flex-col items-end gap-2"><p className="text-xl font-black">INR {w.amount}</p><div className="flex gap-2"><Button variant="ghost" className="text-rose-600 p-1" onClick={() => onProcess(w.id, false)}>Deny</Button><Button variant="success" className="px-3 py-1 text-xs" onClick={() => setApproving(w)}>Approve</Button></div></div></Card> ); })}</div></section>
      {approving && <Modal title="Verify Worker UPI QR" onClose={() => setApproving(null)}><div className="flex flex-col items-center">{users.find(u => u.id === approving.userId)?.qrCode ? <img src={users.find(u => u.id === approving.userId)?.qrCode} className="w-64 h-64 object-contain mb-6 shadow-lg border rounded-xl" /> : <div className="w-64 h-64 bg-slate-100 flex items-center justify-center rounded-xl mb-6 italic text-slate-400">No QR Code</div>}<p className="text-center text-slate-600 mb-6 text-sm">Verify payout via QR before final approval.</p><div className="flex gap-2 w-full"><Button variant="secondary" className="flex-1" onClick={() => setApproving(null)}>Cancel</Button><Button variant="success" className="flex-1" onClick={() => { onProcess(approving.id, true); setApproving(null); }}>Approve Payout</Button></div></div></Modal>}
    </div>
  );
};

const SupportView: React.FC<{ user: User, isSubmitting: boolean, setIsSubmitting: (b: boolean) => void }> = ({ user, isSubmitting, setIsSubmitting }) => {
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); setIsSubmitting(true); const f = e.currentTarget; alert('Support message sent successfully!'); f.reset(); setIsSubmitting(false); };
  return (<div className="max-w-2xl mx-auto space-y-6"><h2 className="text-2xl font-bold">Support</h2><Card><form onSubmit={handleSubmit} className="space-y-4"><div><label className="block text-sm font-semibold mb-1">Name</label><input type="text" value={user.name} disabled className="w-full px-4 py-2 rounded border bg-slate-50" /></div><div><label className="block text-sm font-semibold mb-1">Message</label><textarea required rows={5} className="w-full px-4 py-2 rounded border focus:ring-2 focus:ring-indigo-500 outline-none"></textarea></div><Button type="submit" disabled={isSubmitting} className="w-full py-3">{isSubmitting ? 'Sending...' : 'Send Message'}</Button></form></Card></div>);
}
