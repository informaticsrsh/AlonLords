/* eslint-disable react/prop-types */
import { useState } from 'react';
import { getLord, getUnit, lords } from '@empire/game-core';
import { localizeLord, localizeUnit } from '../i18n';
import { Icon, LordFace, ScoutPortrait, Sigil } from './Insignia';
import { lordArt } from './art';

export function Title({ t, uk, lord, run, hasRun, go, open, watch }) {
  const start = (
    <button className={hasRun ? 'r-quiet' : 'r-gold'} onClick={() => go('faction')}>
      {t('menu.newGame')}
    </button>
  );
  return (
    <section className="title-scene">
      <div className="title-blazon">
        <Sigil />
        <h1 aria-label={t('menu.title')}>
          <span>Alon</span> <span>Lords</span>
        </h1>
        <div className="gold-thread" aria-hidden="true">
          <i />
        </div>
      </div>
      <nav aria-label={uk ? 'Головне меню' : 'Main menu'}>
        {hasRun && (
          <button className="r-gold" onClick={() => go('game')}>
            {uk ? 'Продовжити похід' : 'Continue campaign'}
          </button>
        )}
        {start}
        <button className="r-quiet" onClick={watch}>
          {t('menu.showcase')}
        </button>
        <button className="r-quiet" onClick={() => open('options')}>
          {t('menu.settings')}
        </button>
      </nav>
      {hasRun && (
        <div className="title-record">
          <LordFace lord={lord} />
          <span>
            {lord.name}
            <small>
              {t('lord.level')} {lord.level} · {t('campaign.difficulty')} {run.difficulty}
            </small>
          </span>
        </div>
      )}
    </section>
  );
}

const factions = ['empire', 'necropolis'];
export function Court({ t, uk, selectedLordId, setSelectedLordId, go, details, startNewRun, browse }) {
  const lord = localizeLord(getLord(selectedLordId));
  const faction = lord.primaryFaction;
  const collection = lords.filter(candidate => candidate.primaryFaction === faction).map(localizeLord);
  const [page, setPage] = useState(() => Math.floor(collection.findIndex(c => c.id === selectedLordId) / 4));
  const size = 4;
  const change = id => {
    setSelectedLordId(lords.find(c => c.primaryFaction === id).id);
    setPage(0);
  };
  const [lore, setLore] = useState(false);
  const index = collection.findIndex(c => c.id === selectedLordId);
  const cycle = direction => {
    const next = (index + direction + collection.length) % collection.length;
    setPage(Math.floor(next / size));
    setSelectedLordId(collection[next].id);
  };
  return (
    <section className={`court ${faction}`}>
      <div className="court-portrait" key={lord.id}>
        <img draggable="false" src={lordArt(lord.id)} alt={t('faction.portrait', { name: lord.name })} />
      </div>
      <button className="r-icon court-back" onClick={() => go('menu')} aria-label={t('faction.backToMenu')}>
        <Icon name="back" />
      </button>
      <div className="court-collection">
        {collection.length > size && (
          <button
            className="r-icon"
            aria-label={uk ? 'Попередній лорд' : 'Previous lord'}
            onClick={() => cycle(-1)}
          >
            <Icon name="back" />
          </button>
        )}
        {collection.slice(page * size, (page + 1) * size).map(candidate => (
          <button
            key={candidate.id}
            title={candidate.name}
            aria-label={candidate.name}
            aria-pressed={candidate.id === lord.id}
            onClick={() => setSelectedLordId(candidate.id)}
          >
            <LordFace lord={candidate} />
          </button>
        ))}
        {collection.length > size && (
          <button className="r-icon" aria-label={uk ? 'Наступний лорд' : 'Next lord'} onClick={() => cycle(1)}>
            <Icon name="arrow" />
          </button>
        )}
      </div>
      <div className="court-scroll">
        <div className="court-info">
          <p className="kicker">{t('faction.eyebrow')}</p>
          <nav aria-label={t('faction.listLabel')}>
            {factions.map(id => (
              <button key={id} aria-pressed={faction === id} onClick={() => change(id)}>
                <Icon name={id === 'empire' ? 'sun' : 'skull'} />
                {t(`faction.${id}.name`)}
              </button>
            ))}
          </nav>
          <div key={lord.id} className="court-description">
            <h1>{lord.name}</h1>
            <p>{lord.description}</p>
            <section className="court-skill">
              <div className="r-rune">
                <Icon name={faction === 'empire' ? 'sun' : 'skull'} />
              </div>
              <div>
                <h3>{lord.signatureSkill.name}</h3>
                <p>{lord.signatureSkill.summary}</p>
              </div>
            </section>
            <button className="court-lore" aria-expanded={lore} onClick={() => setLore(!lore)}>
              <Icon name="book" />
              {t(`faction.${faction}.feature`)} {lore ? '−' : '+'}
            </button>
            {lore && (
              <p>
                {t(`faction.${faction}.description`)} {t(`faction.${faction}.mechanic`)}
              </p>
            )}
            <div className="court-units">
              <span className="kicker">{uk ? 'Доступні для найму' : 'Available to recruit'}</span>
              <div>
                {lord.starterUnitIds.map(id => {
                  const unit = localizeUnit(getUnit(id));
                  return <ScoutPortrait key={id} unit={unit} uk={uk} lord={lord} browse={browse} />;
                })}
              </div>
            </div>
          </div>
          <div className="court-commands">
            <button className="r-secondary" onClick={details}>
              {t('faction.lordDetails')}
            </button>
            <button className="r-gold" onClick={startNewRun}>
              {uk ? 'Почати похід' : 'Begin campaign'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
