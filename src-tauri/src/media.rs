//! Musique ou vidéo en cours, telle que Windows la connaît, et volume du PC.

use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct Track {
    title: String,
    artist: String,
    playing: bool,
    /// En secondes. Absentes quand le lecteur ne les donne pas.
    position: Option<f64>,
    length: Option<f64>,
    /// Le lecteur accepte d'aller à un autre moment du morceau.
    seekable: bool,
}

/// Le lecteur ne note sa position que de temps en temps : le temps écoulé depuis s'y ajoute.
#[cfg_attr(not(windows), allow(dead_code))]
fn place(position: f64, length: f64, noted_ago: f64, playing: bool) -> (Option<f64>, Option<f64>) {
    if length <= 0.0 {
        return (None, None);
    }
    let ran = if playing && (0.0..86_400.0).contains(&noted_ago) { noted_ago } else { 0.0 };
    (Some((position + ran).clamp(0.0, length)), Some(length))
}

#[derive(Debug, Serialize)]
pub struct Sound {
    /// De 0 à 100. Absent sans sortie audio.
    volume: Option<u32>,
    muted: bool,
    track: Option<Track>,
}

#[cfg(windows)]
mod windows_sound {
    use super::{place, Sound, Track};
    use crate::com;
    use windows::{
        core::Result,
        Media::Control::{
            GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
            GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
        },
        Storage::Streams::DataReader,
        Win32::{
            Media::Audio::{eCapture, eConsole, eRender, Endpoints::IAudioEndpointVolume, IMMDeviceEnumerator, MMDeviceEnumerator},
            System::Com::{CoCreateInstance, CLSCTX_ALL},
        },
    };

    fn session() -> Result<Session> {
        Manager::RequestAsync()?.join()?.GetCurrentSession()
    }

    /// La sortie audio, ou le micro.
    fn endpoint(mic: bool) -> Result<IAudioEndpointVolume> {
        // SAFETY : appels COM sur un fil préparé par `com`.
        unsafe {
            let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            devices.GetDefaultAudioEndpoint(if mic { eCapture } else { eRender }, eConsole)?.Activate(CLSCTX_ALL, None)
        }
    }

    fn track() -> Result<Track> {
        let session = session()?;
        let about = session.TryGetMediaPropertiesAsync()?.join()?;
        let state = session.GetPlaybackInfo()?;
        let playing = state.PlaybackStatus()? == Status::Playing;
        let seekable = state.Controls().and_then(|c| c.IsPlaybackPositionEnabled()).unwrap_or(false);
        let (position, length) = timeline(&session, playing).unwrap_or_default();
        Ok(Track { title: about.Title()?.to_string(), artist: about.Artist()?.to_string(), playing, position, length, seekable })
    }

    /// Windows compte en dixièmes de microseconde.
    const TICKS: f64 = 1e7;

    fn timeline(session: &Session, playing: bool) -> Result<(Option<f64>, Option<f64>)> {
        const FROM_1601_TO_1970: f64 = 11_644_473_600.0;
        let line = session.GetTimelineProperties()?;
        let start = line.StartTime()?.Duration;
        let seconds = |ticks: i64| (ticks - start) as f64 / TICKS;
        let noted = line.LastUpdatedTime()?.UniversalTime as f64 / TICKS - FROM_1601_TO_1970;
        Ok(place(seconds(line.Position()?.Duration), seconds(line.EndTime()?.Duration), crate::now() as f64 - noted, playing))
    }

    pub fn now() -> std::result::Result<Sound, String> {
        com::media(|| {
            let output = endpoint(false).ok();
            // SAFETY : deux lectures simples.
            let volume = output.as_ref().and_then(|o| unsafe { o.GetMasterVolumeLevelScalar() }.ok()).map(|v| (v * 100.0).round() as u32);
            let muted = output.as_ref().and_then(|o| unsafe { o.GetMute() }.ok()).is_some_and(|m| m.as_bool());
            Ok(Sound { volume, muted, track: track().ok().filter(|t| !t.title.is_empty()) })
        })
    }

    pub fn set_volume(percent: u32) -> std::result::Result<(), String> {
        com::media(move || {
            let output = endpoint(false)?;
            // SAFETY : la valeur reste entre 0 et 1.
            unsafe {
                output.SetMasterVolumeLevelScalar(percent.min(100) as f32 / 100.0, std::ptr::null())?;
                output.SetMute(false, std::ptr::null())
            }
        })
    }

    pub fn mute(mic: bool, on: bool) -> std::result::Result<(), String> {
        // SAFETY : appel COM simple.
        com::media(move || unsafe { endpoint(mic)?.SetMute(on, std::ptr::null()) })
    }

    /// Faux si coupé, `None` sans appareil. À appeler sur un fil préparé par `com`.
    pub fn sounding(mic: bool) -> Option<bool> {
        // SAFETY : une lecture simple.
        endpoint(mic).ok().and_then(|e| unsafe { e.GetMute() }.ok()).map(|m| !m.as_bool())
    }

    pub fn control(action: String) -> std::result::Result<(), String> {
        com::media(move || {
            let session = session()?;
            match action.as_str() {
                "next" => session.TrySkipNextAsync()?.join()?,
                "previous" => session.TrySkipPreviousAsync()?.join()?,
                _ => session.TryTogglePlayPauseAsync()?.join()?,
            };
            Ok(())
        })
    }

    /// Va à ce moment du morceau, en secondes.
    pub fn seek(seconds: f64) -> std::result::Result<(), String> {
        com::media(move || {
            let session = session()?;
            let start = session.GetTimelineProperties()?.StartTime()?.Duration;
            session.TryChangePlaybackPositionAsync(start + (seconds.max(0.0) * TICKS) as i64)?.join()?;
            Ok(())
        })
    }

    pub fn cover() -> std::result::Result<Vec<u8>, String> {
        com::media(|| {
            const MOST: u64 = 8 << 20;
            let stream = session()?.TryGetMediaPropertiesAsync()?.join()?.Thumbnail()?.OpenReadAsync()?.join()?;
            let size = stream.Size()?.min(MOST) as u32;
            let reader = DataReader::CreateDataReader(&stream)?;
            let read = reader.LoadAsync(size)?.join()?;
            let mut bytes = vec![0; read as usize];
            reader.ReadBytes(&mut bytes)?;
            Ok(bytes)
        })
    }
}
#[cfg(windows)]
pub use windows_sound::*;

#[cfg(not(windows))]
mod elsewhere {
    const NO: &str = "Le son demande Windows";
    pub fn now() -> Result<super::Sound, String> {
        Ok(super::Sound { volume: None, muted: false, track: None })
    }
    pub fn set_volume(_: u32) -> Result<(), String> {
        Err(NO.into())
    }
    pub fn control(_: String) -> Result<(), String> {
        Err(NO.into())
    }
    pub fn seek(_: f64) -> Result<(), String> {
        Err(NO.into())
    }
    pub fn cover() -> Result<Vec<u8>, String> {
        Err(NO.into())
    }
}
#[cfg(not(windows))]
pub use elsewhere::*;

#[cfg(test)]
mod tests {
    #[test]
    fn reads_without_a_player() {
        println!("{:?}", super::now().unwrap());
    }

    #[test]
    fn follows_the_track_between_two_notes() {
        assert_eq!(super::place(60.0, 200.0, 5.0, true), (Some(65.0), Some(200.0)));
        assert_eq!(super::place(60.0, 200.0, 5.0, false), (Some(60.0), Some(200.0)));
        assert_eq!(super::place(198.0, 200.0, 5.0, true), (Some(200.0), Some(200.0)));
        // Une date jamais notée, ou un lecteur sans durée.
        assert_eq!(super::place(60.0, 200.0, 1e10, true), (Some(60.0), Some(200.0)));
        assert_eq!(super::place(0.0, 0.0, 0.0, true), (None, None));
    }
}
