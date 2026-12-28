//! Musique ou vidéo en cours, telle que Windows la connaît, et volume du PC.

use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct Track {
    title: String,
    artist: String,
    playing: bool,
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
    use super::{Sound, Track};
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
        Ok(Track { title: about.Title()?.to_string(), artist: about.Artist()?.to_string(), playing: session.GetPlaybackInfo()?.PlaybackStatus()? == Status::Playing })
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
}
