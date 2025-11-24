import argparse
import json
from pathlib import Path
import torch
from torchvision import transforms, models
from PIL import Image


def load_model(checkpoint_path, device):
    ckpt = torch.load(checkpoint_path, map_location=device)
    classes = ckpt.get('classes')
    model = models.resnet18(pretrained=False)
    num_ftrs = model.fc.in_features
    model.fc = torch.nn.Linear(num_ftrs, len(classes))
    model.load_state_dict(ckpt['model_state_dict'])
    model.to(device).eval()
    return model, classes


def predict(image_path, checkpoint_path):
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    model, classes = load_model(checkpoint_path, device)

    transform = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
    ])

    img = Image.open(image_path).convert('RGB')
    x = transform(img).unsqueeze(0).to(device)

    with torch.no_grad():
        out = model(x)
        probs = torch.nn.functional.softmax(out, dim=1)[0]

    topk = torch.topk(probs, k=min(5, probs.size(0)))
    results = []
    for p, idx in zip(topk.values.cpu().numpy(), topk.indices.cpu().numpy()):
        results.append({'class': classes[int(idx)], 'prob': float(p)})

    out_json = {'predictions': results}
    print(json.dumps(out_json))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--image', required=True)
    parser.add_argument('--model', default='artifacts/model_epoch1.pth')
    args = parser.parse_args()
    predict(args.image, args.model)
