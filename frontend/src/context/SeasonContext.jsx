import { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const SeasonContext = createContext(null);

export function SeasonProvider({ children }) {
  const [seasonActive, setSeasonActive] = useState(null);
  const [bannerText, setBannerText] = useState('');
  const [settings, setSettings] = useState({});

  const fetchSeason = () => {
    api.get('/settings/public')
      .then(({ data }) => {
        setSeasonActive(data?.season_active === 'true');
        setBannerText(data?.season_banner_text || '');
        setSettings(data || {});
      })
      .catch(() => setSeasonActive(false));
  };

  useEffect(() => {
    fetchSeason();
  }, []);

  return (
    <SeasonContext.Provider value={{ seasonActive, bannerText, settings, refreshSeason: fetchSeason }}>
      {children}
    </SeasonContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSeason = () => useContext(SeasonContext);
