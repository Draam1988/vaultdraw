#import <AVFoundation/AVFoundation.h>
#import <stdbool.h>

static AVAudioRecorder *recorder;
static AVAudioPlayer *player;

void vaultdraw_microphone_request(void (*complete)(bool, void *), void *context) {
    [AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio
                            completionHandler:^(BOOL granted) {
        complete(granted == YES, context);
    }];
}

static NSURL *audio_url(const char *path) {
    return [NSURL fileURLWithPath:[NSString stringWithUTF8String:path]];
}

bool vaultdraw_recorder_start(const char *path) {
    recorder = [[AVAudioRecorder alloc] initWithURL:audio_url(path)
                                         settings:@{
        AVFormatIDKey: @(kAudioFormatMPEG4AAC),
        AVSampleRateKey: @44100,
        AVNumberOfChannelsKey: @1,
        AVEncoderBitRateKey: @64000
    } error:nil];
    if ([recorder record]) {
        return true;
    }
    recorder = nil;
    return false;
}

void vaultdraw_recorder_stop(void) {
    [recorder stop];
    recorder = nil;
}

bool vaultdraw_audio_play(const char *path) {
    if (path) {
        [player stop];
        player = [[AVAudioPlayer alloc] initWithContentsOfURL:audio_url(path) error:nil];
    }
    if (player.currentTime >= player.duration) {
        player.currentTime = 0;
    }
    return [player play];
}

bool vaultdraw_audio_playing(void) {
    return player.isPlaying;
}

void vaultdraw_audio_pause(void) {
    [player pause];
}

void vaultdraw_audio_stop(void) {
    [player stop];
    player = nil;
}
