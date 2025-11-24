import os
import sys
import time
from pathlib import Path

import torch
from torch import nn
from torch.utils.data import DataLoader
from torchvision import transforms, datasets, models


def main(data_dir, output_dir, epochs=1, batch_size=32):
    data_dir = Path(data_dir)
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')

    transform = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
    ])

    train_dir = data_dir / 'Plant_Disease_Dataset' / 'train'
    val_dir = data_dir / 'Plant_Disease_Dataset' / 'valid'

    train_ds = datasets.ImageFolder(train_dir, transform=transform)
    val_ds = datasets.ImageFolder(val_dir, transform=transform)

    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True, num_workers=2)
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False, num_workers=2)

    # Simple transfer learning with ResNet18
    model = models.resnet18(pretrained=True)
    num_ftrs = model.fc.in_features
    model.fc = nn.Linear(num_ftrs, len(train_ds.classes))
    model = model.to(device)

    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.SGD(model.parameters(), lr=0.001, momentum=0.9)

    def evaluate():
        model.eval()
        correct = 0
        total = 0
        with torch.no_grad():
            for imgs, labels in val_loader:
                imgs = imgs.to(device)
                labels = labels.to(device)
                outputs = model(imgs)
                _, preds = torch.max(outputs, 1)
                correct += (preds == labels).sum().item()
                total += labels.size(0)
        return correct / total if total > 0 else 0.0

    for epoch in range(epochs):
        model.train()
        running_loss = 0.0
        for i, (inputs, labels) in enumerate(train_loader):
            inputs = inputs.to(device)
            labels = labels.to(device)
            optimizer.zero_grad()
            outputs = model(inputs)
            loss = criterion(outputs, labels)
            loss.backward()
            optimizer.step()

            running_loss += loss.item()
            if i % 10 == 0:
                msg = f"epoch={epoch+1}/{epochs} step={i} loss={loss.item():.4f}"
                print(msg)
                sys.stdout.flush()

        val_acc = evaluate()
        print(f"epoch={epoch+1} val_acc={val_acc:.4f}")
        sys.stdout.flush()

        # lightweight checkpoint
        ckpt_path = output_dir / f'model_epoch{epoch+1}.pth'
        torch.save({'model_state_dict': model.state_dict(), 'classes': train_ds.classes}, ckpt_path)

    print('training_completed')
    sys.stdout.flush()


if __name__ == '__main__':
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument('--data', default='../dataset')
    parser.add_argument('--out', default='artifacts')
    parser.add_argument('--epochs', type=int, default=1)
    parser.add_argument('--batch', type=int, default=32)
    args = parser.parse_args()

    main(args.data, args.out, epochs=args.epochs, batch_size=args.batch)
