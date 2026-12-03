v=$1; R=/home/user/RANGA
ffmpeg -nostats -i $R/videos/$v.webm -vn -af "ebur128=peak=true,astats=metadata=0:reset=0,silencedetect=n=-45dB:d=1.0" -f null - 2> $R/analysis/metrics/${v}_audio.log
# per-second RMS/peak
ffmpeg -v error -i $R/videos/$v.webm -vn -af "asetnsamples=48000,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=$R/analysis/metrics/${v}_rms.txt" -f null - 
ffmpeg -v error -i $R/videos/$v.webm -vn -af "asetnsamples=48000,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.Peak_level:file=$R/analysis/metrics/${v}_peak.txt" -f null -
