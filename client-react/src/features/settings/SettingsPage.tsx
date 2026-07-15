import Card from '../../components/ui/Card'
import Button from '../../components/ui/Button'
import { useAuth } from '../../context/AuthContext'
import './settings.css'

export default function SettingsPage() {
  const { customerName, logout } = useAuth()

  return (
    <>
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle">Manage your profile and preferences.</p>
      </div>

      <Card className="settings-card">
        <div className="section-head">
          <span className="section-title">Profile</span>
        </div>
        <div className="settings-row">
          <span className="muted">Name</span>
          <span>{customerName || '—'}</span>
        </div>
        <div className="settings-row">
          <span className="muted">Account type</span>
          <span>Savings</span>
        </div>
        <div className="settings-row">
          <span className="muted">Member since</span>
          <span>2024</span>
        </div>
      </Card>

      <Card className="settings-card">
        <div className="section-head">
          <span className="section-title">Preferences</span>
        </div>
        {[
          ['Email notifications', true],
          ['Transaction alerts', true],
          ['Marketing emails', false],
        ].map(([label, on]) => (
          <div className="settings-row" key={label as string}>
            <span>{label as string}</span>
            <span className={`toggle ${on ? 'is-on' : ''}`} aria-hidden>
              <span className="toggle-knob" />
            </span>
          </div>
        ))}
      </Card>

      <Card className="settings-card">
        <div className="section-head">
          <span className="section-title">Security</span>
        </div>
        <div className="settings-actions">
          <Button variant="secondary">Change password</Button>
          <Button variant="danger" onClick={logout}>
            Sign out
          </Button>
        </div>
      </Card>
    </>
  )
}
