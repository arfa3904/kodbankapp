import CardVisual from './CardVisual'
import PayBills from './PayBills'
import './cards.css'

export default function CardsPage() {
  return (
    <>
      <div>
        <h1 className="page-title">Cards</h1>
        <p className="page-subtitle">Manage your card and pay bills.</p>
      </div>

      <div className="cards-grid">
        <div className="cards-visual-col">
          <CardVisual />
          <div className="card cards-controls">
            <button className="card-toggle">
              <span>🔒</span> Freeze card
            </button>
            <button className="card-toggle">
              <span>⚙️</span> Card settings
            </button>
            <button className="card-toggle">
              <span>📈</span> Set limits
            </button>
          </div>
        </div>
        <PayBills />
      </div>
    </>
  )
}
